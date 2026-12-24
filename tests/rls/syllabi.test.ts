import { afterAll, beforeAll, expect, it } from "vitest";

import { seedId } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type Session, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/** Syllabi (migration 1005). Every block tries to cross. */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const S = SEED.students;
const MAT = "global_primary:4:mat";
const bim = (subject: string, n: number) => seedId(`syllabus:${subject}:${n}`);
const UNITS = JSON.stringify([
  {
    title: "Unidad de prueba",
    from_week: 1,
    to_week: 3,
    can_do: ["Explica una idea"],
    topics: ["Un tema interno"],
    assessed: ["Una ficha"],
    materials: ["Cartulina"],
  },
]);

const course = (who: Session, subject: string) =>
  who.one<{ id: string }>(
    "insert into public.syllabi (subject_id, school_year, created_by) values ($1, 2027, auth.uid()) returning id",
    [subject],
  );
const draft = (who: Session, syllabus: string, bimester: number, units = UNITS) =>
  who.one<{ id: string; version: number }>(
    `insert into public.syllabus_bimesters (syllabus_id, bimester, units, written_by)
     values ($1, $2, $3::jsonb, auth.uid()) returning id, version`,
    [syllabus, bimester, units],
  );
const submit = (who: Session, id: string) =>
  who.query(
    `update public.syllabus_bimesters set status = 'en_revision', submitted_by = auth.uid(),
            submitted_at = now() where id = $1 returning id`,
    [id],
  );
const publish = (who: Session, id: string) =>
  who.query(
    `update public.syllabus_bimesters set status = 'publicado', published_by = auth.uid(),
            published_at = now() where id = $1 returning id`,
    [id],
  );
const sendBack = (who: Session, id: string, note: string | null) =>
  who.query(
    `update public.syllabus_bimesters set status = 'borrador', return_note = $2,
            returned_by = case when $2::text is null then null else auth.uid() end
      where id = $1 returning id`,
    [id, note],
  );
const sees = async (who: Session, id: string) =>
  (await who.query("select id from public.syllabus_bimesters where id = $1", [id])).length;
const family = (who: Session, student: string) =>
  who.query<{ subject_id: string; bimester: number; title: string }>(
    "select * from app.family_syllabus($1)",
    [student],
  );

describeTable("syllabi", () => {
  it("the course's teacher starts it: the timetable says who that is", async () => {
    // English in 4.º B is Andrés's, not the tutor's.
    const writes = async (who: string) =>
      (
        await db.as
          .staff(who)
          .query<{ subject_id: string }>("select subject_id from app.my_syllabus_courses()")
      ).map((r) => r.subject_id);
    expect(await writes("andres")).toEqual(
      expect.arrayContaining(["global_primary:4:ing", "global_secondary:3:ing"]),
    );
    expect(await writes("andres")).not.toContain(MAT);
    expect(await writes("lucia")).toContain(MAT);
    expect(await writes("lucia")).not.toContain("global_primary:4:ing");
    for (const who of ["rosa", "teresa", "mariela", "karen"]) expect(await writes(who)).toEqual([]);

    for (const who of ["andres", "diego", "rosa", "teresa", "mariela"])
      await expectRefused(course(db.as.staff(who), "global_primary:4:per"), DENIED);
    await course(db.as.staff("lucia"), "global_primary:4:per");
  });

  it("only its teacher changes the cover's sentence, and nothing else of it", async () => {
    const id = seedId(`syllabus:${MAT}`);
    const voice = (who: Session) =>
      who.query("update public.syllabi set voice = 'Otra frase' where id = $1 returning id", [id]);
    expect(await voice(db.as.staff("lucia"))).toHaveLength(1);
    for (const who of ["andres", "rosa", "teresa"])
      expect(await voice(db.as.staff(who))).toEqual([]);
    await expectRefused(
      db.as.staff("lucia").query("update public.syllabi set school_year = 2026"),
      DENIED,
    );
  });

  it("families and students read no row of it", async () => {
    for (const who of [db.as.guardian("rosa_torres"), db.as.student("mateo")])
      expect(await who.query("select id from public.syllabi")).toEqual([]);
  });
});

describeTable("syllabus_bimesters", () => {
  it("colleagues read what is published; the work before it, its writer and its reviewers", async () => {
    const inReview = bim("global_primary:4:cie", 2);
    const unfinished = bim(MAT, 3);
    for (const who of ["lucia", "rosa", "teresa"]) {
      expect(await sees(db.as.staff(who), inReview), who).toBe(1);
      expect(await sees(db.as.staff(who), unfinished), who).toBe(1);
    }
    for (const who of ["andres", "diego", "carla", "mariela", "karen"]) {
      expect(await sees(db.as.staff(who), inReview), who).toBe(0);
      expect(await sees(db.as.staff(who), unfinished), who).toBe(0);
      expect(await sees(db.as.staff(who), bim(MAT, 2)), who).toBe(1);
    }
    for (const who of [db.as.guardian("rosa_torres"), db.as.student("mateo")])
      expect(await who.query("select id from public.syllabus_bimesters")).toEqual([]);
  });

  it("a family gets the short version, for its own child's courses, once published", async () => {
    const rosa = db.as.guardian("rosa_torres");
    const mine = await family(rosa, S.valentina!);
    expect(new Set(mine.map((u) => u.subject_id))).toContain(MAT);
    expect(mine.some((u) => u.subject_id === "global_primary:4:cie")).toBe(false);
    expect(mine.some((u) => u.subject_id === MAT && u.bimester === 3)).toBe(false);
    expect(JSON.stringify(mine)).not.toMatch(/Regletas|Ficha|assessed|materials|topics/);
    expect(await family(rosa, S.camila!)).toEqual([]);
    expect((await family(db.as.student("mateo"), S.mateo!)).length).toBeGreaterThan(0);
    expect(await family(db.as.student("mateo"), S.valentina!)).toEqual([]);
    // Staff: the child's own section only.
    expect((await family(db.as.staff("lucia"), S.valentina!)).length).toBeGreaterThan(0);
    expect(await family(db.as.staff("karen"), S.valentina!)).toEqual([]);
  });

  it("writes, sends, returns with a note, sends again and publishes: each step its own person", async () => {
    const lucia = db.as.staff("lucia");
    const rosa = db.as.staff("rosa");
    const { id: syllabus } = await course(lucia, "global_primary:4:art");
    await expectRefused(draft(db.as.staff("andres"), syllabus, 2), DENIED);
    await expectRefused(draft(rosa, syllabus, 2), DENIED);
    const { id } = await draft(lucia, syllabus, 2);
    await expectRefused(draft(lucia, syllabus, 2), /syllabus_bimesters_open_idx/);

    // Coordination does not write in a teacher's draft, nor publish what was not sent.
    await expectRefused(
      rosa.query("update public.syllabus_bimesters set units = '[]' where id = $1", [id]),
      /syllabus_not_the_writer/,
    );
    await expectRefused(publish(rosa, id), /syllabus_in_review/);
    await submit(lucia, id);
    // Its writer cannot publish it, and it does not change while it is read.
    await expectRefused(publish(lucia, id), /syllabus_needs_reviewer/);
    await expectRefused(
      lucia.query("update public.syllabus_bimesters set units = '[]' where id = $1", [id]),
      /syllabus_in_review/,
    );
    await expectRefused(sendBack(rosa, id, null), /syllabus_return_needs_note/);
    // Leadership reads it, but this stage has its coordinator.
    await sendBack(db.as.staff("teresa"), id, "Desde dirección").then(
      (r) => expect(r).toEqual([]),
      (e) => expect(String(e)).toMatch(/needs_reviewer/),
    );
    await sendBack(rosa, id, "Falta cómo se evalúa la segunda parte");
    await submit(lucia, id);
    await expectRefused(
      rosa.query(
        `update public.syllabus_bimesters set status = 'publicado', published_by = $2,
                published_at = now() where id = $1`,
        [id, SEED.staff.teresa],
      ),
      /syllabus_needs_reviewer/,
    );
    await publish(rosa, id);
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.syllabus_bimesters set units = '[]' where id = $1", [id]),
      ),
      /syllabus_published/,
    );

    // It reaches the family and the units a draft of that section may cite.
    const read = await family(db.as.guardian("rosa_torres"), S.valentina!);
    expect(read.map((u) => u.title)).toContain("Unidad de prueba");
    const cited = await db.system((tx) =>
      tx.query<{ section_id: string; outcomes: { text: string }[] }>(
        "select section_id, outcomes from public.syllabus_units where title = 'Unidad de prueba'",
      ),
    );
    expect(cited.map((u) => u.section_id)).toEqual([SEED.sections["4b"]]);
    expect(cited[0]!.outcomes.map((o) => o.text)).toEqual(["Explica una idea"]);

    // A correction is a new version; the family keeps reading the last published one.
    const second = await draft(lucia, syllabus, 2, UNITS.replace("de prueba", "corregida"));
    expect(second.version).toBe(2);
    const titles = async () =>
      (await family(db.as.guardian("rosa_torres"), S.valentina!)).map((u) => u.title);
    expect(await titles()).toContain("Unidad de prueba");
    await submit(lucia, second.id);
    await publish(rosa, second.id);
    expect(await titles()).toContain("Unidad corregida");
    expect(await titles()).not.toContain("Unidad de prueba");
  });

  it("the examples of the seed never reach a Momento's draft", async () => {
    const rows = await db.system((tx) =>
      tx.query("select id from public.syllabus_units where title = 'Fracciones en la feria'"),
    );
    expect(rows).toEqual([]);
  });

  it("nothing incomplete, unplaced or malformed is sent", async () => {
    const lucia = db.as.staff("lucia");
    const { id: syllabus } = await course(lucia, "global_primary:4:glo");
    const { id } = await draft(lucia, syllabus, 1, "[]");
    await expectRefused(submit(lucia, id), /syllabus_incomplete/);
    await lucia.query(
      "update public.syllabus_bimesters set units = $2::jsonb, leftover = 'Una línea' where id = $1",
      [id, UNITS],
    );
    await expectRefused(submit(lucia, id), /syllabus_has_leftover/);
    for (const bad of [
      '{"title":"x"}',
      '[{"title":"x"}]',
      UNITS.replace('"from_week":1', '"from_week":99'),
      UNITS.replace('"from_week":1', '"from_week":9'),
      UNITS.replace('["Una ficha"]', "[4]"),
    ])
      await expectRefused(
        lucia.query("update public.syllabus_bimesters set units = $2::jsonb where id = $1", [
          id,
          bad,
        ]),
        /units_check|check constraint/,
      );
    await expectRefused(lucia.query("delete from public.syllabus_bimesters"), DENIED);
    await expectRefused(
      db.system((tx) => tx.query("delete from public.syllabus_bimesters")),
      /append_only/,
    );
  });

  it("where a stage has no coordinator, leadership reviews; never someone else's stage", async () => {
    const id = bim("early_years:4:mat", 2);
    expect(await publish(db.as.staff("rosa"), id).catch(() => [])).toEqual([]);
    expect(await publish(db.as.staff("teresa"), id)).toHaveLength(1);
  });

  it("the change feed tells whoever may read the row, and no family", async () => {
    const feed = "select id from public.changes where kind = 'silabo' and entity_id = $1";
    const id = bim("early_years:4:mat", 2);
    expect((await db.as.staff("carla").query(feed, [id])).length).toBeGreaterThan(0);
    expect(await db.as.guardian("rosa_torres").query(feed, [id])).toEqual([]);
    const review = bim("global_primary:4:cie", 2);
    expect((await db.as.staff("rosa").query(feed, [review])).length).toBeGreaterThan(0);
    expect(await db.as.staff("diego").query(feed, [review])).toEqual([]);
  });
});
