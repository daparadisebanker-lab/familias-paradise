import { afterAll, beforeAll, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const version = async (kind: string) =>
  (
    await db.system((tx) =>
      tx.one<{ version: string }>(
        "select version from public.consent_documents where kind = $1 order by effective_from desc limit 1",
        [kind],
      ),
    )
  ).version;

describeTable("consent_documents", () => {
  it("everyone signed in reads the published texts", async () => {
    expect(
      (await db.as.guardian("rosa_torres").query("select kind from public.consent_documents"))
        .length,
    ).toBeGreaterThan(0);
    expect(
      (await db.as.student("mateo").query("select kind from public.consent_documents")).length,
    ).toBeGreaterThan(0);
  });
  it("only admin publishes a new version", async () => {
    const insert =
      "insert into public.consent_documents (kind, version, title, body, effective_from) values ('imagen', '9.9', 'Prueba', 'Texto de prueba.', current_date)";
    await expectRefused(db.as.guardian("rosa_torres").query(insert), DENIED);
    await expectRefused(db.as.staff("lucia").query(insert), DENIED);
    await expectRefused(db.as.staff("teresa").query(insert), DENIED);
  });
  it("nobody edits a published text", async () => {
    await expectRefused(
      db.as.staff("karen").query("update public.consent_documents set title = 'X'"),
      DENIED,
    );
  });
});

describeTable("consents", () => {
  it("a guardian reads only their own consents", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query<{ guardian_id: string }>("select guardian_id from public.consents");
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.guardian_id))).toEqual(new Set([SEED.guardians.rosa_torres]));
  });
  it("a guardian cannot record consent for a child that is not theirs", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(
          "insert into public.consents (guardian_id, student_id, kind, version) values ($1, $2, 'imagen', $3)",
          [SEED.guardians.rosa_torres, SEED.students.camila, await version("imagen")],
        ),
      DENIED,
    );
  });
  it("a guardian cannot record consent on behalf of another guardian", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(
          "insert into public.consents (guardian_id, student_id, kind, version) values ($1, $2, 'imagen', $3)",
          [SEED.guardians.jorge_quispe, SEED.students.valentina, await version("imagen")],
        ),
      DENIED,
    );
  });
  it("an unverified guardian cannot record consent", async () => {
    await expectRefused(
      db.as
        .guardian("pedro_ramos")
        .query(
          "insert into public.consents (guardian_id, student_id, kind, version) values ($1, $2, 'imagen', $3)",
          [SEED.guardians.pedro_ramos, SEED.students.camila, await version("imagen")],
        ),
      DENIED,
    );
  });
  it("a verified guardian grants a withheld consent, then revokes it; nothing else may change", async () => {
    const g = db.as.guardian("milagros_huaman");
    const [row] = await g.query<{ id: string }>(
      "insert into public.consents (guardian_id, student_id, kind, version) values ($1, $2, 'imagen', $3) returning id",
      [SEED.guardians.milagros_huaman, SEED.students.camila, await version("imagen")],
    );
    await expectRefused(
      g.query("update public.consents set kind = 'voz' where id = $1", [row!.id]),
      /consent_immutable/,
    );
    expect(
      await g.query("update public.consents set revoked_at = now() where id = $1 returning id", [
        row!.id,
      ]),
    ).toHaveLength(1);
    await expectRefused(g.query("delete from public.consents where id = $1", [row!.id]), DENIED);
  });
  it("even the system cannot delete a consent record", async () => {
    await expectRefused(
      db.system((tx) =>
        tx.query("delete from public.consents where guardian_id = $1", [
          SEED.guardians.rosa_torres,
        ]),
      ),
      /append_only/,
    );
  });
  it("the section tutor reads consents of their students only", async () => {
    const lucia = await db.as
      .staff("lucia")
      .query<{ student_id: string }>("select distinct student_id from public.consents");
    expect(lucia.map((r) => r.student_id)).toContain(SEED.students.valentina);
    expect(lucia.map((r) => r.student_id)).not.toContain(SEED.students.mateo);
  });
  it("students, leadership and psychology read no consents", async () => {
    expect(await db.as.student("mateo").query("select id from public.consents")).toEqual([]);
    expect(await db.as.staff("teresa").query("select id from public.consents")).toEqual([]);
    expect(await db.as.staff("mariela").query("select id from public.consents")).toEqual([]);
  });
  it("staff cannot grant consent for a family", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.consents (guardian_id, student_id, kind, version) values ($1, $2, 'imagen', $3)",
          [SEED.guardians.milagros_huaman, SEED.students.camila, await version("imagen")],
        ),
      DENIED,
    );
  });
});
