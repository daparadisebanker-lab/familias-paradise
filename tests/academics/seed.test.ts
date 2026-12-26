import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { freshDb, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

/**
 * The academic seed (src/seed/academics.ts) reads the roster the rest of the seed wrote, so
 * every seeded student gets attendance, evidence and bimester I results, including sections
 * added later (4.º A, seed revision 3). The totals below were derived by running the seed
 * (since revision 2027.4); a change to the roster or the calendar changes them on purpose.
 */
describe("academic seed", () => {
  it("covers every active student of every section", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ name: string; students: number; att: number; ev: number; res: number }>(
        `select s.name,
                count(distinct st.id)::int as students,
                count(distinct a.student_id)::int as att,
                count(distinct e.student_id)::int as ev,
                count(distinct r.student_id)::int as res
           from public.sections s
           join public.students st on st.section_id = s.id and st.active
           left join public.attendance a on a.student_id = st.id
           left join public.learning_evidence e on e.student_id = st.id
           left join public.learning_results r on r.student_id = st.id
          group by s.name order by s.name`,
      ),
    );
    expect(rows).toHaveLength(10);
    expect(rows.map((r) => r.name)).toContain("4.º A");
    for (const r of rows) {
      expect(r.att, r.name).toBe(r.students);
      expect(r.ev, r.name).toBe(r.students);
      expect(r.res, r.name).toBe(r.students);
    }
  });

  it("gives each student a bimester I result in every subject of their grade", async () => {
    const missing = await db.system((tx) =>
      tx.query(
        `select st.id, cs.id as subject
           from public.students st
           join public.sections s on s.id = st.section_id
           join public.curriculum_subjects cs
             on cs.stage = s.stage and cs.grade = substring(s.grade_label from '^\\s*(\\d+)')::int
          where st.active
            and not exists (select 1 from public.learning_results r
                             where r.student_id = st.id and r.subject_id = cs.id and r.bimester = 1)`,
      ),
    );
    expect(missing).toEqual([]);
  });

  it("has the totals set in seed revision 2027.4", async () => {
    const totals = await db.system((tx) =>
      tx.one(
        `select (select count(*)::int from public.students where active) as students,
                (select count(*)::int from public.attendance) as attendance,
                (select count(*)::int from public.learning_evidence) as evidence,
                (select count(*)::int from public.learning_results) as results,
                (select count(*)::int from public.school_events) as events,
                (select count(*)::int from public.curriculum_subjects) as subjects,
                (select count(*)::int from public.curriculum_statements) as statements`,
      ),
    );
    expect(totals).toEqual({
      students: 168,
      attendance: 9659,
      evidence: 3619,
      results: 1344,
      events: 3,
      subjects: 112,
      statements: 463,
    });
  });
});
