import { afterAll, beforeAll, expect, it } from "vitest";

import { ASCEND_STEPS } from "@/lib/ascend/steps";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/**
 * Paradise Ascend (migration 0010). The path is reference data every signed-in person reads.
 * The records: the student and their guardians see their own, the tutor of the section sees
 * the section, nobody else sees a row; coordination and leadership read whole-number counts
 * only (app.ascend_counts). The student notes decisions and questions; the tutor records the
 * rest, in their own name. Only Global Secondary students are on the path. Append-only.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const MATEO = SEED.students.mateo!; // 3.º A, tutor diego; guardians rosa_torres, jorge_quispe
const NAOMI = SEED.students["5b_naomi"]!; // 5.º B, tutor ricardo
const VALENTINA = SEED.students.valentina!; // Early Years

const recordsOf = (rows: { student_id: string }[]) => [...new Set(rows.map((r) => r.student_id))];
const SELECT = "select student_id from public.ascend_records";

describeTable("ascend_steps", () => {
  it("everyone signed in reads the path, and it matches the copy in src/lib/ascend/steps.ts", async () => {
    for (const s of [
      db.as.student("mateo"),
      db.as.guardian("rosa_torres"),
      db.as.staff("diego"),
      db.as.staff("teresa"),
    ]) {
      const rows = await s.query<{
        key: string;
        position: number;
        stage: string;
        grade: number;
        title: string;
        short_label: string;
        description: string;
        family_line: string | null;
        routes: boolean;
      }>(
        "select key, position, stage::text as stage, grade, title, short_label, description, family_line, routes from public.ascend_steps order by position",
      );
      expect(
        rows.map((r) => ({
          key: r.key,
          position: r.position,
          stage: r.stage,
          grade: r.grade,
          title: r.title,
          shortLabel: r.short_label,
          description: r.description,
          familyLine: r.family_line,
          routes: r.routes,
        })),
      ).toEqual(ASCEND_STEPS);
    }
  });
  it("nobody signed in writes the path, and anonymous reads nothing", async () => {
    for (const s of [db.as.staff("teresa"), db.as.staff("karen"), db.as.student("mateo")]) {
      await expectRefused(
        s.query("update public.ascend_steps set title = 'Otro' where key = 'organiza'"),
        DENIED,
      );
      await expectRefused(
        s.query(
          "insert into public.ascend_steps (key, position, stage, grade, title, short_label, description) values ('x', 50, 'decide', 5, 'x', 'x', 'x')",
        ),
        DENIED,
      );
    }
    await expectRefused(db.as.anon().query("select key from public.ascend_steps"), DENIED);
  });
});

describeTable("ascend_records", () => {
  it("the student reads only their own records", async () => {
    const rows = await db.as.student("mateo").query<{ student_id: string }>(SELECT);
    expect(rows.length).toBeGreaterThan(0);
    expect(recordsOf(rows)).toEqual([MATEO]);
  });
  it("a guardian reads their Global Secondary child's records, not another family's", async () => {
    const rows = await db.as.guardian("rosa_torres").query<{ student_id: string }>(SELECT);
    expect(recordsOf(rows)).toEqual([MATEO]);
    const other = await db.as.guardian("familia_5b_naomi").query<{ student_id: string }>(SELECT);
    expect(recordsOf(other)).toEqual([NAOMI]);
  });
  it("the tutor reads the section's records; another tutor and an assigned teacher read none of them", async () => {
    const diego = await db.as.staff("diego").query<{ student_id: string }>(SELECT);
    expect(diego.map((r) => r.student_id)).toContain(MATEO);
    expect(diego.map((r) => r.student_id)).not.toContain(NAOMI);
    const ricardo = await db.as.staff("ricardo").query<{ student_id: string }>(SELECT);
    expect(ricardo.map((r) => r.student_id)).toContain(NAOMI);
    expect(ricardo.map((r) => r.student_id)).not.toContain(MATEO);
    for (const key of ["lucia", "andres"]) {
      expect(await db.as.staff(key).query(SELECT)).toEqual([]);
    }
  });
  it("coordination, leadership, psychology and the office read no row", async () => {
    for (const key of ["rosa", "teresa", "mariela", "karen"]) {
      expect(await db.as.staff(key).query(SELECT)).toEqual([]);
    }
    await expectRefused(db.as.anon().query(SELECT), DENIED);
  });
  it("the student notes a decision or a question for themself only", async () => {
    const mateo = db.as.student("mateo");
    await mateo.query(
      `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, by_student)
       values ($1, 'intereses', 'pregunta', '¿Puedo estudiar algo que mezcle dibujo y números?', '2027-05-27', true)`,
      [MATEO],
    );
    await expectRefused(
      mateo.query(
        `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, by_student)
         values ($1, 'intereses', 'pregunta', 'No es mío', '2027-05-27', true)`,
        [NAOMI],
      ),
      DENIED,
    );
    // A conversation is the tutor's to record, not the student's.
    await expectRefused(
      mateo.query(
        `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, by_student)
         values ($1, 'intereses', 'conversacion', 'Conversé', '2027-05-27', true)`,
        [MATEO],
      ),
      /check constraint/,
    );
  });
  it("the tutor records for the section in their own name only", async () => {
    const diego = db.as.staff("diego");
    await diego.query(
      `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, staff_id, by_student)
       values ($1, 'intereses', 'conversacion', 'Conversamos sobre lo que le gusta dibujar.', '2027-05-27', $2, false)`,
      [MATEO, SEED.staff.diego],
    );
    // Not in another tutor's name, not for another section, not as the student.
    await expectRefused(
      diego.query(
        `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, staff_id, by_student)
         values ($1, 'intereses', 'conversacion', 'x', '2027-05-27', $2, false)`,
        [MATEO, SEED.staff.lucia],
      ),
      DENIED,
    );
    await expectRefused(
      diego.query(
        `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, staff_id, by_student)
         values ($1, 'plan', 'conversacion', 'x', '2027-05-27', $2, false)`,
        [NAOMI, SEED.staff.diego],
      ),
      DENIED,
    );
    for (const key of ["andres", "teresa", "rosa"]) {
      await expectRefused(
        db.as.staff(key).query(
          `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, staff_id, by_student)
           values ($1, 'intereses', 'evidencia', 'x', '2027-05-27', $2, false)`,
          [MATEO, SEED.staff[key]],
        ),
        DENIED,
      );
    }
  });
  it("a guardian writes nothing", async () => {
    await expectRefused(
      db.as.guardian("rosa_torres").query(
        `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, by_student)
         values ($1, 'intereses', 'pregunta', 'x', '2027-05-27', true)`,
        [MATEO],
      ),
      DENIED,
    );
  });
  it("only Global Secondary students are on the path, and a route only where the step compares", async () => {
    await expectRefused(
      db.system((tx) =>
        tx.query(
          `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, by_student)
           values ($1, 'organiza', 'pregunta', 'x', '2027-05-27', true)`,
          [VALENTINA],
        ),
      ),
      /ascend_global_secondary_only/,
    );
    await expectRefused(
      db.as.student("mateo").query(
        `insert into public.ascend_records (student_id, step_key, kind, route, note, occurred_on, by_student)
         values ($1, 'intereses', 'decision', 'tacna', 'x', '2027-05-27', true)`,
        [MATEO],
      ),
      /ascend_route_not_on_step/,
    );
  });
  it("is append-only, for everyone", async () => {
    await expectRefused(
      db.as
        .staff("diego")
        .query("update public.ascend_records set note = 'otra' where student_id = $1", [MATEO]),
      /forbid|append|DENIED|permission denied|row-level/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query("delete from public.ascend_records where student_id = $1", [MATEO]),
      ),
      /./,
    );
  });
  it("counts are for coordination and leadership only, in whole numbers", async () => {
    const rows = await db.as
      .staff("teresa")
      .query<{ dimension: string; key: string; students: number }>(
        "select dimension, key, students from app.ascend_counts()",
      );
    const total = rows.find((r) => r.dimension === "total")!.students;
    expect(total).toBeGreaterThan(0);
    for (const r of rows) {
      expect(Number.isInteger(r.students)).toBe(true);
      expect(r.students).toBeLessThanOrEqual(total);
    }
    expect(rows.filter((r) => r.dimension === "paso")).toHaveLength(ASCEND_STEPS.length);
    expect(rows.filter((r) => r.dimension === "ruta").map((r) => r.key)).toEqual([
      "tacna",
      "peru",
      "extranjero",
    ]);
    for (const key of ["diego", "andres", "mariela", "karen"]) {
      await expectRefused(db.as.staff(key).query("select * from app.ascend_counts()"), /forbidden/);
    }
    await expectRefused(
      db.as.student("mateo").query("select * from app.ascend_counts()"),
      /forbidden/,
    );
    await expectRefused(
      db.as.guardian("rosa_torres").query("select * from app.ascend_counts()"),
      /forbidden/,
    );
    await expectRefused(db.as.anon().query("select * from app.ascend_counts()"), /./);
  });
});
