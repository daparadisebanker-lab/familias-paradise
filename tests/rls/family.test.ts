import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CURRENT_WEEK } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/**
 * Family experience (migration 0600): conversation requests, approved thread patterns, the
 * voice-consent rule on replies and the two state functions a guardian may call.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const W = SEED.window;
const HARD = W("valentina", 9); // hard week with a «propuesta» behind row
const PLAIN = W("valentina", 12);
const request =
  "insert into public.conversation_requests (window_id, guardian_id, kind) values ($1, $2, $3) returning id, student_id";

describeTable("conversation_requests", () => {
  it("a guardian asks for a conversation on their child's delivered window; student_id comes from the window", async () => {
    const [row] = await db.as
      .guardian("rosa_torres")
      .query<{ id: string; student_id: string }>(request, [
        HARD,
        SEED.guardians.rosa_torres,
        "conversacion",
      ]);
    expect(row?.student_id).toBe(SEED.students.valentina);
  });

  it("accepting the proposal needs a hard week with a proposal", async () => {
    await db.as
      .guardian("rosa_torres")
      .query(request, [HARD, SEED.guardians.rosa_torres, "acepta_propuesta"]);
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(request, [PLAIN, SEED.guardians.rosa_torres, "acepta_propuesta"]),
      /conversation_request_no_proposal/,
    );
  });

  it("asking twice for the same thing is refused by the unique key (the app uses on conflict do nothing)", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(request, [HARD, SEED.guardians.rosa_torres, "conversacion"]),
      /duplicate key|unique/,
    );
  });

  it("another family, a co-guardian's name, an unverified guardian and anon are refused", async () => {
    await expectRefused(
      db.as
        .guardian("milagros_huaman")
        .query(request, [HARD, SEED.guardians.milagros_huaman, "conversacion"]),
      DENIED,
    );
    await expectRefused(
      db.as
        .guardian("jorge_quispe")
        .query(request, [HARD, SEED.guardians.rosa_torres, "conversacion"]),
      DENIED,
    );
    await expectRefused(
      db.as
        .guardian("pedro_ramos")
        .query(request, [W("camila", 12), SEED.guardians.pedro_ramos, "conversacion"]),
      DENIED,
    );
    await expectRefused(
      db.as.anon().query(request, [HARD, SEED.guardians.rosa_torres, "conversacion"]),
      DENIED,
    );
  });

  it("a window not yet delivered cannot carry a request", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(request, [W("valentina", CURRENT_WEEK), SEED.guardians.rosa_torres, "conversacion"]),
      /conversation_request_window_not_delivered|permission denied/,
    );
  });

  it("the requester sees their own; the co-guardian, another family and other sections do not", async () => {
    const own = await db.as
      .guardian("rosa_torres")
      .query("select id from public.conversation_requests");
    expect(own.length).toBe(2);
    expect(
      await db.as.guardian("jorge_quispe").query("select id from public.conversation_requests"),
    ).toEqual([]);
    expect(
      await db.as.guardian("milagros_huaman").query("select id from public.conversation_requests"),
    ).toEqual([]);
    expect(await db.as.staff("diego").query("select id from public.conversation_requests")).toEqual(
      [],
    );
    expect(
      await db.as.student("valentina").query("select id from public.conversation_requests"),
    ).toEqual([]);
  });

  it("the section tutor reads and acknowledges in their own name only", async () => {
    const rows = await db.as
      .staff("lucia")
      .query<{ id: string }>("select id from public.conversation_requests");
    expect(rows.length).toBe(2);
    const id = rows[0]!.id;
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "update public.conversation_requests set acknowledged_by = $2, acknowledged_at = now() where id = $1",
          [id, SEED.staff.diego],
        ),
      DENIED,
    );
    await db.as
      .staff("lucia")
      .query(
        "update public.conversation_requests set acknowledged_by = $2, acknowledged_at = now() where id = $1",
        [id, SEED.staff.lucia],
      );
    const updated = await db.as
      .staff("diego")
      .query(
        "update public.conversation_requests set acknowledged_by = $2 where id = $1 returning id",
        [id, SEED.staff.diego],
      );
    expect(updated).toEqual([]);
  });

  it("the request itself is immutable and cannot be deleted", async () => {
    const [row] = await db.as
      .staff("lucia")
      .query<{ id: string }>("select id from public.conversation_requests limit 1");
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.conversation_requests set guardian_id = $2 where id = $1", [
          row!.id,
          SEED.guardians.jorge_quispe,
        ]),
      ),
      /conversation_request_immutable/,
    );
    await expectRefused(
      db.as.guardian("rosa_torres").query("delete from public.conversation_requests"),
      DENIED,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query("delete from public.conversation_requests where id = $1", [row!.id]),
      ),
    );
  });
});

describeTable("thread_patterns", () => {
  it("a family sees only the approved pattern of their own child", async () => {
    const rosa = await db.as
      .guardian("rosa_torres")
      .query<{ student_id: string; status: string }>(
        "select student_id, status from public.thread_patterns",
      );
    expect(rosa).toEqual([{ student_id: SEED.students.valentina, status: "aprobado" }]);
    expect(
      await db.as.guardian("milagros_huaman").query("select id from public.thread_patterns"),
    ).toEqual([]);
    expect(
      await db.as.guardian("pedro_ramos").query("select id from public.thread_patterns"),
    ).toEqual([]);
    expect(
      await db.as
        .anon()
        .query("select id from public.thread_patterns")
        .catch(() => []),
    ).toEqual([]);
  });

  it("the proposed pattern stays invisible to the family and the student until approved", async () => {
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("select id from public.thread_patterns where student_id = $1", [
          SEED.students.mateo,
        ]),
    ).toEqual([]);
    expect(await db.as.student("mateo").query("select id from public.thread_patterns")).toEqual([]);
    expect(
      (
        await db.as
          .student("valentina")
          .query<{ student_id: string }>("select student_id from public.thread_patterns")
      ).map((r) => r.student_id),
    ).toEqual([SEED.students.valentina]);
  });

  it("the section tutor sees and reviews; other staff cannot", async () => {
    expect(
      (
        await db.as
          .staff("diego")
          .query("select id from public.thread_patterns where student_id = $1", [
            SEED.students.mateo,
          ])
      ).length,
    ).toBe(1);
    expect(
      await db.as
        .staff("lucia")
        .query("select id from public.thread_patterns where student_id = $1", [
          SEED.students.mateo,
        ]),
    ).toEqual([]);
    const none = await db.as
      .staff("lucia")
      .query(
        "update public.thread_patterns set status = 'aprobado', reviewed_by = $2 where student_id = $1 returning id",
        [SEED.students.mateo, SEED.staff.lucia],
      );
    expect(none).toEqual([]);
    await expectRefused(
      db.as
        .staff("diego")
        .query(
          "update public.thread_patterns set status = 'aprobado', reviewed_by = $2 where student_id = $1",
          [SEED.students.mateo, SEED.staff.lucia],
        ),
    );
    const [approved] = await db.as
      .staff("diego")
      .query<{ reviewed_at: string | null }>(
        "update public.thread_patterns set status = 'aprobado', reviewed_by = $2 where student_id = $1 returning reviewed_at",
        [SEED.students.mateo, SEED.staff.diego],
      );
    expect(approved?.reviewed_at).toBeTruthy();
    expect(
      (
        await db.as
          .guardian("rosa_torres")
          .query("select id from public.thread_patterns where student_id = $1", [
            SEED.students.mateo,
          ])
      ).length,
    ).toBe(1);
  });

  it("an approved pattern can only be withdrawn; it cannot be rewritten or deleted", async () => {
    await expectRefused(
      db.as
        .staff("diego")
        .query("update public.thread_patterns set statement = $2 where student_id = $1", [
          SEED.students.mateo,
          "Otra frase cualquiera para probar.",
        ]),
    );
    await expectRefused(
      db.as
        .staff("diego")
        .query("delete from public.thread_patterns where student_id = $1", [SEED.students.mateo]),
      DENIED,
    );
    await db.as
      .staff("diego")
      .query(
        "update public.thread_patterns set status = 'descartado', reviewed_by = $2 where student_id = $1",
        [SEED.students.mateo, SEED.staff.diego],
      );
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("select id from public.thread_patterns where student_id = $1", [
          SEED.students.mateo,
        ]),
    ).toEqual([]);
  });

  it("families and students cannot propose or approve patterns", async () => {
    const insert =
      "insert into public.thread_patterns (student_id, school_year, statement, proposed_by) values ($1, 2027, 'Una frase de prueba larga.', 'staff')";
    await expectRefused(
      db.as.guardian("rosa_torres").query(insert, [SEED.students.valentina]),
      DENIED,
    );
    await expectRefused(
      db.as.student("valentina").query(insert, [SEED.students.valentina]),
      DENIED,
    );
    await expectRefused(db.as.staff("diego").query(insert, [SEED.students.valentina]), DENIED);
  });

  it("a specialist teacher of the section cannot publish or approve a pattern alone", async () => {
    await expectRefused(
      db.as
        .staff("andres")
        .query(
          "insert into public.thread_patterns (student_id, school_year, statement, proposed_by, status, reviewed_by) values ($1, 2027, 'Una frase escrita sin la tutora.', 'staff', 'aprobado', $2)",
          [SEED.students.valentina, SEED.staff.andres],
        ),
      /only the tutor/,
    );
    const [proposed] = await db.as
      .staff("andres")
      .query<{ id: string }>(
        "insert into public.thread_patterns (student_id, school_year, statement, proposed_by) values ($1, 2027, 'Una frase propuesta por inglés.', 'staff') returning id",
        [SEED.students.valentina],
      );
    await expectRefused(
      db.as
        .staff("andres")
        .query(
          "update public.thread_patterns set status = 'aprobado', reviewed_by = $2 where id = $1",
          [proposed!.id, SEED.staff.andres],
        ),
      /only the tutor/,
    );
    expect(
      await db.as
        .staff("lucia")
        .query(
          "update public.thread_patterns set status = 'aprobado', reviewed_by = $2 where id = $1 returning id",
          [proposed!.id, SEED.staff.lucia],
        ),
    ).toHaveLength(1);
  });
});

describe("replies · voice needs the guardian's voice consent", () => {
  let bruno: string[] = [];
  beforeAll(async () => {
    bruno = (
      await db.as
        .guardian("carmen_paredes")
        .query<{ id: string }>(
          "select w.id from public.windows w where w.student_id = $1 and w.status in ('entregado','abierto','respondido') order by w.delivered_at",
          [SEED.students.bruno],
        )
    ).map((r) => r.id);
    expect(bruno.length).toBeGreaterThanOrEqual(1);
  });
  const voice =
    "insert into public.replies (window_id, guardian_id, audio_path, audio_seconds) values ($1, $2, $3, 12) returning id";
  it("with an active voz consent a voice reply is accepted", async () => {
    const rows = await db.as
      .guardian("carmen_paredes")
      .query(voice, [bruno[0], SEED.guardians.carmen_paredes, "respuestas/x/a.webm"]);
    expect(rows.length).toBe(1);
  });
  it("once revoked, a voice reply is refused; text is still accepted", async () => {
    await db.system((tx) =>
      tx.query(
        "update public.consents set revoked_at = greatest(now(), granted_at) where guardian_id = $1 and student_id = $2 and kind = 'voz' and revoked_at is null",
        [SEED.guardians.luis_mendoza, SEED.students.bruno],
      ),
    );
    await expectRefused(
      db.as
        .guardian("luis_mendoza")
        .query(voice, [bruno[0], SEED.guardians.luis_mendoza, "respuestas/x/b.webm"]),
      /consent_required: voz/,
    );
    const rows = await db.as
      .guardian("luis_mendoza")
      .query(
        "insert into public.replies (window_id, guardian_id, text) values ($1, $2, 'Gracias.') returning id",
        [bruno[0], SEED.guardians.luis_mendoza],
      );
    expect(rows.length).toBe(1);
  });
});

describe("app.family_window_note and app.family_week_note", () => {
  const note = "select state, student_id from app.family_window_note($1)";
  it("tells a guardian their own child's window is withdrawn or not yet delivered", async () => {
    expect(
      (await db.as.guardian("carmen_paredes").query<{ state: string }>(note, [W("bruno", 11)]))[0]
        ?.state,
    ).toBe("retirada");
    expect(
      (
        await db.as
          .guardian("rosa_torres")
          .query<{ state: string }>(note, [W("valentina", CURRENT_WEEK)])
      )[0]?.state,
    ).toBe("pendiente");
  });
  it("says nothing about another family's window: same as an id that does not exist", async () => {
    const other = await db.as.guardian("milagros_huaman").query(note, [W("bruno", 11)]);
    const missing = await db.as
      .guardian("milagros_huaman")
      .query(note, ["00000000-0000-4000-8000-000000000000"]);
    expect(other).toEqual(missing);
    expect(other).toEqual([]);
    expect(await db.as.guardian("pedro_ramos").query(note, [W("camila", CURRENT_WEEK)])).toEqual(
      [],
    );
    expect(await db.as.staff("lucia").query(note, [W("valentina", CURRENT_WEEK)])).toEqual([]);
  });
  it("week note: holiday and markers for own children only", async () => {
    const week = "select app.family_week_note($1, $2) as note";
    const own = await db.as
      .guardian("carmen_paredes")
      .one<{ note: string | null }>(week, [SEED.students.bruno, SEED.week(11)]);
    expect(own.note).toBe("retirada");
    const other = await db.as
      .guardian("milagros_huaman")
      .one<{ note: string | null }>(week, [SEED.students.bruno, SEED.week(11)]);
    expect(other.note).toBeNull();
  });
  it("anon cannot call either function", async () => {
    await expectRefused(db.as.anon().query(note, [W("bruno", 11)]), DENIED);
  });
});
