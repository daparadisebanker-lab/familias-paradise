import { afterAll, beforeAll, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const HASH = "a".repeat(64);
const insertCode = (hash = HASH, student = SEED.students.mateo, by = SEED.staff.diego) =>
  `insert into public.student_class_codes (student_id, issued_by, code_hash, created_at, expires_at)
   values ('${student}', '${by}', '${hash}', now(), now() + interval '20 minutes')`;

describeTable("student_class_codes", () => {
  it("the tutor of 3.º A issues a code for a student with an account", async () => {
    await db.as.staff("diego").query(insertCode());
    const rows = await db.as
      .staff("diego")
      .query<{ student_id: string }>("select student_id from public.student_class_codes");
    expect(rows.map((r) => r.student_id)).toEqual([SEED.students.mateo]);
  });
  it("nobody signed in reads the code digest, not even the tutor who issued it", async () => {
    await expectRefused(
      db.as.staff("diego").query("select code_hash from public.student_class_codes"),
      DENIED,
    );
  });
  it("another tutor, an assigned teacher, the coordinator and leadership cannot issue or read", async () => {
    for (const key of ["lucia", "andres", "rosa", "teresa"]) {
      await expectRefused(db.as.staff(key).query(insertCode("b".repeat(64))), DENIED);
      expect(await db.as.staff(key).query("select id from public.student_class_codes")).toEqual([]);
    }
  });
  it("a tutor cannot issue a code in another tutor's name or for a student without an account", async () => {
    await expectRefused(
      db.as.staff("diego").query(insertCode("c".repeat(64), SEED.students.mateo, SEED.staff.lucia)),
      DENIED,
    );
    await expectRefused(
      db.as.staff("diego").query(insertCode("d".repeat(64), SEED.students.valeria)),
      DENIED,
    );
  });
  it("students and families see nothing and write nothing", async () => {
    expect(await db.as.student("mateo").query("select id from public.student_class_codes")).toEqual(
      [],
    );
    expect(
      await db.as.guardian("rosa_torres").query("select id from public.student_class_codes"),
    ).toEqual([]);
    await expectRefused(
      db.as
        .student("mateo")
        .query(insertCode("e".repeat(64), SEED.students.mateo, SEED.staff.diego)),
      DENIED,
    );
  });
  it("only the revocation can change, and never the consumption", async () => {
    await expectRefused(
      db.as.staff("diego").query("update public.student_class_codes set consumed_at = now()"),
      DENIED,
    );
    expect(
      await db.as
        .staff("diego")
        .query("update public.student_class_codes set revoked_at = now() returning id"),
    ).toHaveLength(1);
  });
  it("a code cannot live more than 30 minutes", async () => {
    await expectRefused(
      db.as.staff("diego").query(
        `insert into public.student_class_codes (student_id, issued_by, code_hash, created_at, expires_at)
           values ($1, $2, $3, now(), now() + interval '2 hours')`,
        [SEED.students.mateo, SEED.staff.diego, "f".repeat(64)],
      ),
      /check constraint/,
    );
  });
});

describeTable("student_talk_requests", () => {
  it("a student asks to talk in their own name only", async () => {
    await db.as
      .student("daniela")
      .query("insert into public.student_talk_requests (student_id) values ($1)", [
        SEED.students.daniela,
      ]);
    await expectRefused(
      db.as
        .student("daniela")
        .query("insert into public.student_talk_requests (student_id) values ($1)", [
          SEED.students.mateo,
        ]),
      DENIED,
    );
  });
  it("another student, families, other tutors and leadership see nothing", async () => {
    expect(
      await db.as.student("mateo").query("select id from public.student_talk_requests"),
    ).toEqual([]);
    for (const key of ["lucia", "teresa", "rosa", "andres"]) {
      expect(await db.as.staff(key).query("select id from public.student_talk_requests")).toEqual(
        [],
      );
    }
    expect(
      await db.as.guardian("rosa_torres").query("select id from public.student_talk_requests"),
    ).toEqual([]);
  });
  it("the tutor sees it and marks it seen in their own name", async () => {
    const diego = db.as.staff("diego");
    expect(await diego.query("select id from public.student_talk_requests")).toHaveLength(1);
    await expectRefused(
      diego.query("update public.student_talk_requests set seen_at = now(), seen_by = $1", [
        SEED.staff.rosa,
      ]),
      DENIED,
    );
    expect(
      await diego.query(
        "update public.student_talk_requests set seen_at = now(), seen_by = $1 returning id",
        [SEED.staff.diego],
      ),
    ).toHaveLength(1);
  });
  it("a student cannot mark their own request as seen", async () => {
    expect(
      await db.as
        .student("daniela")
        .query(
          "update public.student_talk_requests set seen_at = now(), seen_by = $1 returning id",
          [SEED.staff.diego],
        ),
    ).toEqual([]);
  });
});
