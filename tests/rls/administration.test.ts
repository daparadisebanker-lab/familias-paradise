import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, expect, it } from "vitest";

import { seedId } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type Session, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/**
 * The administration modules (migrations 1000–1003): announcements and their approval,
 * conversations with their internal notes, and timetables. Every block tries to cross.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const S = SEED.students;
const T = SEED.staff;
const PENDING = seedId("announcement:talleres");
const SHOWN = seedId("announcement:entrada");
const LECTURA = seedId("conversation:lectura");
const MANANAS = seedId("conversation:mananas");

const newAnnouncement = (who: Session, audience: [string, string | null, number | null]) =>
  who.one<{ id: string }>(
    `insert into public.announcements
       (kind, title, body, audience, audience_stage, audience_grade, shows_from, shows_until, created_by)
     values ('comunicado', 'Aviso de prueba', 'Un texto de prueba para las familias.', $1, $2, $3,
             '2027-05-27', '2027-06-03', auth.uid()) returning id`,
    audience,
  );
const setStatus = (who: Session, id: string, status: string) =>
  who.query(
    `update public.announcements
        set status = $2, approved_by = case when $2 = 'aprobado' then auth.uid() else approved_by end
      where id = $1 returning id`,
    [id, status],
  );
const visibleTo = async (who: Session, table: string, id: string) =>
  (await who.query(`select id from public.${table} where id = $1`, [id])).length;

describeTable("announcements", () => {
  it("families read only what leadership approved; teachers too", async () => {
    const rosa = db.as.guardian("rosa_torres");
    expect(await visibleTo(rosa, "announcements", SHOWN)).toBe(1);
    expect(await visibleTo(rosa, "announcements", PENDING)).toBe(0);
    expect(await visibleTo(db.as.staff("lucia"), "announcements", PENDING)).toBe(0);
    expect(await visibleTo(db.as.staff("karen"), "announcements", PENDING)).toBe(1);
    expect(await db.as.student("mateo").query("select id from public.announcements")).toEqual([]);
  });

  it("only leadership approves, in its own name, and never on insert", async () => {
    const { id } = await newAnnouncement(db.as.staff("rosa"), ["todos", null, null]);
    await expectRefused(setStatus(db.as.staff("rosa"), id, "aprobado"), /invalid_transition/);
    await setStatus(db.as.staff("rosa"), id, "por_aprobar");
    await expectRefused(setStatus(db.as.staff("rosa"), id, "aprobado"), /needs_leadership/);
    await expectRefused(setStatus(db.as.staff("karen"), id, "aprobado"), /needs_leadership/);
    await expectRefused(
      db.as
        .staff("rosa")
        .query(
          "update public.announcements set status = 'aprobado', approved_by = $2 where id = $1",
          [id, T.teresa],
        ),
      /needs_leadership/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "update public.announcements set status = 'aprobado', approved_by = $2 where id = $1",
          [id, T.rosa],
        ),
      ),
      /needs_leadership/,
    );
    await setStatus(db.as.staff("teresa"), id, "aprobado");
    expect(await visibleTo(db.as.guardian("rosa_torres"), "announcements", id)).toBe(1);
    await expectRefused(
      db.as.staff("teresa").query(
        `insert into public.announcements (kind, title, body, audience, shows_from, shows_until, created_by, status)
           values ('comunicado', 'Directo', 'Sin pasar por la aprobación.', 'todos', '2027-05-27', '2027-05-28', auth.uid(), 'por_aprobar')`,
      ),
      /starts_as_draft/,
    );
  });

  it("changing an approved text takes it away from families until it is approved again", async () => {
    const { id } = await newAnnouncement(db.as.staff("rosa"), ["todos", null, null]);
    await setStatus(db.as.staff("rosa"), id, "por_aprobar");
    await setStatus(db.as.staff("teresa"), id, "aprobado");
    await db.as
      .staff("karen")
      .query("update public.announcements set title = 'Otro título' where id = $1", [id]);
    const row = await db.as
      .staff("teresa")
      .one<{ status: string; version: number; approved_by: string | null }>(
        "select status, version, approved_by from public.announcements where id = $1",
        [id],
      );
    expect(row).toEqual({ status: "borrador", version: 2, approved_by: null });
    expect(await visibleTo(db.as.guardian("rosa_torres"), "announcements", id)).toBe(0);
  });

  it("a stage's announcement does not reach a family of another stage", async () => {
    const { id } = await newAnnouncement(db.as.staff("rosa"), ["etapa", "early_years", null]);
    await setStatus(db.as.staff("rosa"), id, "por_aprobar");
    await setStatus(db.as.staff("teresa"), id, "aprobado");
    expect(await visibleTo(db.as.guardian("rosa_torres"), "announcements", id)).toBe(1); // Thiago
    expect(await visibleTo(db.as.guardian("milagros_huaman"), "announcements", id)).toBe(0);
    // Withdrawn: gone for the family, but its change still tells an open page to refresh.
    await setStatus(db.as.staff("teresa"), id, "retirado");
    expect(await visibleTo(db.as.guardian("rosa_torres"), "announcements", id)).toBe(0);
    const feed = (who: Session) =>
      who.query<{ kind: string }>("select kind from public.changes where entity_id = $1", [id]);
    expect((await feed(db.as.guardian("rosa_torres"))).map((c) => c.kind)).toEqual([
      "comunicado",
      "comunicado",
    ]);
    expect(await feed(db.as.guardian("milagros_huaman"))).toEqual([]);
  });

  it("teachers and guardians cannot write one, and a school-wide «aviso» cannot skip it", async () => {
    await expectRefused(newAnnouncement(db.as.staff("lucia"), ["todos", null, null]), DENIED);
    await expectRefused(
      newAnnouncement(db.as.guardian("rosa_torres"), ["todos", null, null]),
      DENIED,
    );
    await expectRefused(
      db.as
        .staff("rosa")
        .query(
          "insert into public.school_events (kind, title, starts_on, audience, created_by, source) values ('aviso', 'Para todos', '2027-06-04', 'todos', auth.uid(), 'Coordinación')",
        ),
      DENIED,
    );
  });
});

describeTable("announcement_views", () => {
  const see = (who: Session, id: string, guardian: string) =>
    who.query(
      "insert into public.announcement_views (announcement_id, guardian_id) values ($1, $2)",
      [id, guardian],
    );
  it("a guardian records only their own, and only for an announcement they can read", async () => {
    const rosa = db.as.guardian("rosa_torres");
    await see(rosa, SHOWN, SEED.guardians.rosa_torres!);
    await expectRefused(see(rosa, SHOWN, SEED.guardians.milagros_huaman!), DENIED);
    await expectRefused(see(rosa, PENDING, SEED.guardians.rosa_torres!), DENIED);
    expect(
      await db.as.guardian("milagros_huaman").query("select * from public.announcement_views"),
    ).toEqual([]);
  });
  it("the staff get a count, never who; a teacher and a family get nothing", async () => {
    expect(await db.as.staff("teresa").query("select * from public.announcement_views")).toEqual(
      [],
    );
    expect(
      await db.as.staff("rosa").query("select * from app.announcement_seen_counts()"),
    ).toHaveLength(1);
    await expectRefused(
      db.as.staff("lucia").query("select * from app.announcement_seen_counts()"),
      /forbidden/,
    );
    await expectRefused(
      db.as.guardian("rosa_torres").query("select * from app.announcement_seen_counts()"),
      /forbidden/,
    );
  });
});

const open = async (who: Session, student: string, guardian: string, by = "familia") => {
  const id = randomUUID();
  await who.query(
    `insert into public.conversations (id, student_id, guardian_id, topic, subject, opened_by)
     values ($1, $2, $3, 'otro', 'Una consulta', $4)`,
    [id, student, guardian, by],
  );
  return id;
};
const say = (
  who: Session,
  conversation: string,
  body: string,
  o: { note?: boolean; to?: string[]; asks?: string; answers?: string } = {},
) => {
  const id = randomUUID();
  const mine = who.actor.kind === "guardian" ? "author_guardian_id" : "author_staff_id";
  return who
    .query(
      `insert into public.conversation_messages
         (id, conversation_id, visibility, ${mine}, body, note_to, asks_staff_id, answers_id, created_at)
       values ($1, $2, $3, auth.uid(), $4, $5::uuid[], $6, $7, clock_timestamp())`,
      [
        id,
        conversation,
        o.note ? "interna" : "familia",
        body,
        o.to ? `{${o.to.join(",")}}` : null,
        o.asks ?? null,
        o.answers ?? null,
      ],
    )
    .then(() => id);
};
const invite = (who: Session, conversation: string, staff: string, history: boolean) =>
  who.query(
    `insert into public.conversation_members (conversation_id, staff_id, added_by, added_at, sees_from)
     values ($1, $2, auth.uid(), clock_timestamp(), case when $3::boolean then null else clock_timestamp() end)`,
    [conversation, staff, history],
  );

describeTable("conversations", () => {
  it("only its guardian and the staff in it read one", async () => {
    expect(await visibleTo(db.as.guardian("rosa_torres"), "conversations", LECTURA)).toBe(1);
    expect(await visibleTo(db.as.guardian("milagros_huaman"), "conversations", LECTURA)).toBe(0);
    expect(await visibleTo(db.as.staff("lucia"), "conversations", LECTURA)).toBe(1);
    for (const other of ["diego", "andres", "mariela", "rosa", "teresa", "karen"])
      expect(await visibleTo(db.as.staff(other), "conversations", LECTURA)).toBe(0);
    expect(await db.as.student("valentina").query("select id from public.conversations")).toEqual(
      [],
    );
  });

  it("the names on a case are read only by who is in it (app.conversation_heads)", async () => {
    const heads = async (who: Session) =>
      (
        await who.query<{ conversation_id: string }>(
          "select conversation_id from app.conversation_heads()",
        )
      ).map((r) => r.conversation_id);
    // Psychology was invited to one, and reads its names without reading the student's row.
    expect(await heads(db.as.staff("mariela"))).toEqual([MANANAS]);
    expect(await visibleTo(db.as.staff("mariela"), "students", S.camila!)).toBe(0);
    expect(await heads(db.as.guardian("rosa_torres"))).toEqual([LECTURA]);
    for (const other of ["diego", "rosa", "teresa", "karen"])
      expect(await heads(db.as.staff(other))).toEqual([]);
    expect(await heads(db.as.student("valentina"))).toEqual([]);
  });

  it("a guardian opens one about their own child only, and the tutor is in it from the start", async () => {
    const rosa = db.as.guardian("rosa_torres");
    const id = await open(rosa, S.mateo!, SEED.guardians.rosa_torres!);
    expect(await visibleTo(db.as.staff("diego"), "conversations", id)).toBe(1);
    await expectRefused(
      open(rosa, S.camila!, SEED.guardians.rosa_torres!),
      /guardian_not_verified/,
    );
    await expectRefused(open(rosa, S.camila!, SEED.guardians.milagros_huaman!), DENIED);
  });

  it("a teacher opens one with a verified guardian of their section; the tutor is included", async () => {
    const id = await open(
      db.as.staff("andres"),
      S.valentina!,
      SEED.guardians.rosa_torres!,
      "colegio",
    );
    expect(await visibleTo(db.as.staff("lucia"), "conversations", id)).toBe(1);
    expect(await visibleTo(db.as.staff("andres"), "conversations", id)).toBe(1);
    await expectRefused(
      open(db.as.staff("carla"), S.valentina!, SEED.guardians.rosa_torres!, "colegio"),
      DENIED,
    );
    await expectRefused(
      open(db.as.staff("lucia"), S.valentina!, SEED.guardians.milagros_huaman!, "colegio"),
      /guardian_not_verified/,
    );
  });

  it("nobody edits the state by hand; only staff in it close it", async () => {
    await expectRefused(
      db.as.staff("lucia").query("update public.conversations set status = 'cerrada'"),
      DENIED,
    );
    for (const who of [db.as.guardian("rosa_torres"), db.as.staff("diego")])
      await expectRefused(
        who.query("select app.close_conversation($1, now())", [LECTURA]),
        /forbidden/,
      );
    const id = await open(db.as.guardian("rosa_torres"), S.valentina!, SEED.guardians.rosa_torres!);
    await db.as.staff("lucia").query("select app.close_conversation($1, now())", [id]);
    await say(db.as.guardian("rosa_torres"), id, "Una cosa más.");
    expect(
      await db.as
        .guardian("rosa_torres")
        .one("select status, waiting_on from public.conversations where id = $1", [id]),
    ).toEqual({ status: "abierta", waiting_on: "colegio" });
  });
});

describeTable("conversation_members", () => {
  it("only staff in the conversation invite, in their own name; families never do", async () => {
    await expectRefused(invite(db.as.staff("diego"), LECTURA, T.diego!, true), DENIED);
    await expectRefused(invite(db.as.guardian("rosa_torres"), LECTURA, T.diego!, true), DENIED);
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.conversation_members (conversation_id, staff_id, added_by) values ($1, $2, $3)",
          [LECTURA, T.andres, T.rosa],
        ),
      DENIED,
    );
    await expectRefused(
      invite(db.as.staff("lucia"), LECTURA, T.karen!, true),
      /member_not_available/,
    );
  });

  it("without the history, the invited person reads only what comes next, and cannot pass on more", async () => {
    const id = await open(db.as.guardian("rosa_torres"), S.valentina!, SEED.guardians.rosa_torres!);
    const before = await say(db.as.guardian("rosa_torres"), id, "Lo primero.");
    await invite(db.as.staff("lucia"), id, T.andres!, false);
    const after = await say(db.as.guardian("rosa_torres"), id, "Lo segundo.");
    const andres = db.as.staff("andres");
    expect(await visibleTo(andres, "conversation_messages", before)).toBe(0);
    expect(await visibleTo(andres, "conversation_messages", after)).toBe(1);
    await expectRefused(invite(andres, id, T.rosa!, true), DENIED);
    // Once out, nothing more; and the record of having been there stays.
    await db.as
      .staff("lucia")
      .query(
        "update public.conversation_members set left_at = now() where conversation_id = $1 and staff_id = $2",
        [id, T.andres],
      );
    expect(await visibleTo(andres, "conversation_messages", after)).toBe(0);
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "update public.conversation_members set left_at = now() where conversation_id = $1 and staff_id = $2",
          [id, T.andres],
        ),
      /member_immutable/,
    );
  });

  it("the family reads who is in it, by name; another family reads nothing", async () => {
    const people = "select display_name from app.conversation_people($1)";
    expect(await db.as.guardian("milagros_huaman").query(people, [MANANAS])).toHaveLength(2);
    expect(await db.as.guardian("rosa_torres").query(people, [MANANAS])).toEqual([]);
    expect(await db.as.staff("diego").query(people, [MANANAS])).toEqual([]);
    expect(
      await db.as.guardian("milagros_huaman").query("select id from public.conversation_members"),
    ).toEqual([]);
  });
});

describeTable("conversation_messages", () => {
  it("a family never reads an internal note, nor a sign that it exists", async () => {
    const milagros = db.as.guardian("milagros_huaman");
    const state = () =>
      milagros.one(
        "select status, waiting_on, waiting_since, last_message_at from public.conversations where id = $1",
        [MANANAS],
      );
    const before = await state();
    const note = await say(db.as.staff("mariela"), MANANAS, "Una nota interna.", { note: true });
    expect(await visibleTo(milagros, "conversation_messages", note)).toBe(0);
    expect(await state()).toEqual(before);
    const feed = "select id from public.changes where entity_id = $1";
    expect(await milagros.query(feed, [note])).toEqual([]);
    expect(await db.as.staff("lucia").query(feed, [note])).toHaveLength(1);
    expect(
      await milagros.query(
        "select id from public.conversation_messages where visibility = 'interna'",
      ),
    ).toEqual([]);
  });

  it("a note for named people is read by them alone, among the staff in the case", async () => {
    const id = await open(db.as.guardian("rosa_torres"), S.valentina!, SEED.guardians.rosa_torres!);
    await invite(db.as.staff("lucia"), id, T.mariela!, true);
    await invite(db.as.staff("lucia"), id, T.andres!, true);
    const note = await say(db.as.staff("lucia"), id, "Solo para Psicología.", {
      note: true,
      to: [T.mariela!],
    });
    expect(await visibleTo(db.as.staff("mariela"), "conversation_messages", note)).toBe(1);
    expect(await visibleTo(db.as.staff("lucia"), "conversation_messages", note)).toBe(1);
    expect(await visibleTo(db.as.staff("andres"), "conversation_messages", note)).toBe(0);
    await expectRefused(
      say(db.as.staff("lucia"), id, "Para alguien de fuera.", { note: true, to: [T.teresa!] }),
      /note_reader_not_in_conversation/,
    );
  });

  it("a review is asked of someone in the case and answered by that person", async () => {
    const ask = seedId("message:mananas:1");
    await expectRefused(
      say(db.as.staff("lucia"), MANANAS, "Yo misma.", { note: true, answers: ask }),
      /review_answer_mismatch/,
    );
    await expectRefused(
      say(db.as.staff("lucia"), LECTURA, "Sin invitar.", { note: true, asks: T.mariela }),
      /review_not_possible/,
    );
    await say(db.as.staff("mariela"), MANANAS, "Lo revisé.", { note: true, answers: ask });
  });

  it("nobody writes as someone else, from outside, or changes what was said", async () => {
    await expectRefused(say(db.as.guardian("milagros_huaman"), LECTURA, "Hola."), DENIED);
    await expectRefused(say(db.as.staff("diego"), LECTURA, "Hola."), DENIED);
    await expectRefused(
      say(db.as.guardian("rosa_torres"), LECTURA, "Nota.", { note: true }),
      /violates|row-level/,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.conversation_messages (conversation_id, visibility, author_guardian_id, body) values ($1, 'familia', $2, 'Hola')",
          [LECTURA, SEED.guardians.rosa_torres],
        ),
      DENIED,
    );
    await expectRefused(
      db.as.staff("lucia").query("update public.conversation_messages set body = 'Otra'"),
      DENIED,
    );
    await expectRefused(
      db.system((tx) => tx.query("update public.conversation_messages set body = 'Otra'")),
      /append_only/,
    );
  });

  it("a guardian whose link is revoked stops reading", async () => {
    const id = await open(
      db.as.guardian("milagros_huaman"),
      S.camila!,
      SEED.guardians.milagros_huaman!,
    );
    await db.system((tx) =>
      tx.query(
        "update public.guardian_students set revoked_at = now() where guardian_id = $1 and student_id = $2",
        [SEED.guardians.milagros_huaman, S.camila],
      ),
    );
    expect(await visibleTo(db.as.guardian("milagros_huaman"), "conversations", id)).toBe(0);
  });
});

describeTable("bell_periods", () => {
  it("everyone signed in reads the hours; nobody writes them from the app", async () => {
    expect(
      (await db.as.guardian("rosa_torres").query("select id from public.bell_periods")).length,
    ).toBeGreaterThan(0);
    await expectRefused(
      db.as.staff("rosa").query("update public.bell_periods set label = 'Otra'"),
      DENIED,
    );
  });
});

const draft = (who: Session, section: string, startsOn = "2027-06-07") =>
  who.one<{ id: string }>(
    "insert into public.timetables (section_id, starts_on, created_by) values ($1, $2, auth.uid()) returning id",
    [SEED.sections[section], startsOn],
  );
const block = (
  who: Session,
  timetable: string,
  weekday: number,
  position: number,
  subject: string,
  teacher: string,
  room: string | null = null,
) =>
  who.query(
    "insert into public.timetable_blocks (timetable_id, weekday, position, subject_id, teacher_staff_id, room) values ($1, $2, $3, $4, $5, $6)",
    [timetable, weekday, position, subject, teacher, room],
  );
const publish = (who: Session, id: string) =>
  who.query(
    "update public.timetables set status = 'publicado', published_by = auth.uid(), published_at = now() where id = $1 returning id",
    [id],
  );

describeTable("timetables", () => {
  it("a family reads its children's published timetables; a student, their own", async () => {
    const sections = async (who: Session) =>
      (await who.query<{ section_id: string }>("select section_id from public.timetables"))
        .map((r) => r.section_id)
        .sort();
    expect(await sections(db.as.guardian("rosa_torres"))).toEqual(
      [SEED.sections["4b"], SEED.sections["3a"], SEED.sections.sala4].sort(),
    );
    expect(await sections(db.as.guardian("familia_samuel"))).toEqual([SEED.sections["4b"]]);
    expect(await sections(db.as.student("mateo"))).toEqual([SEED.sections["3a"]]);
  });

  it("only the coordinator of the stage writes one; a draft is not the families' nor the teachers'", async () => {
    const rosa = db.as.staff("rosa");
    const { id } = await draft(rosa, "4b");
    expect(await visibleTo(db.as.guardian("rosa_torres"), "timetables", id)).toBe(0);
    expect(await visibleTo(db.as.staff("lucia"), "timetables", id)).toBe(0);
    expect(await visibleTo(db.as.staff("teresa"), "timetables", id)).toBe(1);
    for (const who of ["lucia", "teresa", "karen"])
      await expectRefused(draft(db.as.staff(who), "2a"), DENIED);
    // Rosa coordinates Global Primary and Global Secondary, not Early Years.
    await expectRefused(draft(rosa, "sala4"), DENIED);
    await expectRefused(publish(rosa, id), /timetable_empty/);
  });

  it("the same teacher or room in two places at once cannot be published", async () => {
    const rosa = db.as.staff("rosa");
    const { id } = await draft(rosa, "3a");
    // Andrés is with 4.º B on Monday at the first hour.
    await block(rosa, id, 1, 1, "global_secondary:3:ing", T.andres!);
    const clashes = await rosa.query<{ kind: string; other_section: string }>(
      "select kind, other_section from app.timetable_clashes($1)",
      [id],
    );
    expect(clashes).toEqual([{ kind: "docente", other_section: "4.º B" }]);
    await expectRefused(publish(rosa, id), /timetable_clash/);
    await expectRefused(
      db.as.staff("lucia").query("select * from app.timetable_clashes($1)", [id]),
      /forbidden/,
    );
    await rosa.query(
      "update public.timetable_blocks set position = 3 where timetable_id = $1 and position = 1",
      [id],
    );
    await publish(rosa, id);
    await expectRefused(
      rosa.query("update public.timetables set starts_on = '2027-06-08' where id = $1", [id]),
      /timetable_published/,
    );
    const feed = "select id from public.changes where kind = 'horario' and entity_id = $1";
    expect(await db.as.guardian("rosa_torres").query(feed, [id])).toHaveLength(1);
    expect(await db.as.guardian("familia_samuel").query(feed, [id])).toEqual([]);
  });
});

const tutorOf = async (section: string) =>
  (
    await db.system((tx) =>
      tx.one<{ t: string }>("select tutor_staff_id as t from public.sections where id = $1", [
        SEED.sections[section],
      ]),
    )
  ).t;

describeTable("timetable_blocks", () => {
  it("follow their timetable: another family and a teacher cannot read or write a draft's", async () => {
    const rosa = db.as.staff("rosa");
    const { id } = await draft(rosa, "2a");
    await block(rosa, id, 1, 1, "global_primary:2:mat", await tutorOf("2a"));
    expect(
      await rosa.query("select * from public.timetable_blocks where timetable_id = $1", [id]),
    ).toHaveLength(1);
    for (const who of [db.as.guardian("rosa_torres"), db.as.staff("lucia")]) {
      expect(
        await who.query("select * from public.timetable_blocks where timetable_id = $1", [id]),
      ).toEqual([]);
      await expectRefused(block(who, id, 2, 1, "global_primary:2:mat", T.lucia!), /./);
    }
    const all = await db.as
      .guardian("familia_samuel")
      .query<{ timetable_id: string }>("select distinct timetable_id from public.timetable_blocks");
    expect(all).toEqual([{ timetable_id: seedId("timetable:4b") }]);
  });

  it("a block names a class hour, a course of the grade and a teacher of the section", async () => {
    const rosa = db.as.staff("rosa");
    const { id } = await draft(rosa, "6a");
    const tutor = await tutorOf("6a");
    await expectRefused(block(rosa, id, 1, 4, "global_primary:6:mat", tutor), /not_a_class_period/);
    await expectRefused(block(rosa, id, 1, 1, "global_primary:4:mat", tutor), /subject_mismatch/);
    await expectRefused(
      block(rosa, id, 1, 1, "global_primary:6:mat", T.lucia!),
      /teacher_not_in_section/,
    );
    await block(rosa, id, 1, 1, "global_primary:6:mat", tutor);
  });

  it("a published timetable's blocks do not change, not even for the system", async () => {
    const where = "where timetable_id = $1 and weekday = 1 and position = 1";
    const id = seedId("timetable:4b");
    await expectRefused(
      db.system((tx) =>
        tx.query(`update public.timetable_blocks set room = 'Otra' ${where}`, [id]),
      ),
      /timetable_published/,
    );
    await expectRefused(
      db.as.staff("rosa").query(`delete from public.timetable_blocks ${where}`, [id]),
      /timetable_published/,
    );
  });
});
