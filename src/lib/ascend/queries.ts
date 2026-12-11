import { withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { studentShortName } from "@/lib/format";

import {
  ASCEND_ROUTES,
  ASCEND_STEP_KEYS,
  gsGrade,
  type AscendKind,
  type AscendRoute,
  type AscendStep,
  type AscendStepKey,
} from "./model";
import { shapeAscendPath, type AscendPath, type AscendRecord } from "./path";

/**
 * Paradise Ascend reads (migration 0010). Every read runs as the person asking (withActor),
 * so row-level security decides: the student and their guardians see their own records, the
 * tutor the records of the sections they tutor, coordination and leadership only counts
 * (app.ascend_counts). Only Global Secondary students are on the path: for anyone else these
 * functions return null, and the screens show nothing about Ascend.
 */

interface StepRow {
  key: string;
  position: number;
  stage: string;
  grade: number;
  title: string;
  short_label: string;
  description: string;
  family_line: string | null;
  routes: boolean;
}

interface RecordRow {
  id: string;
  student_id: string;
  step_key: string;
  kind: string;
  route: string | null;
  note: string;
  occurred_on: string;
  by_student: boolean;
}

/** The path, in order (reference data every signed-in person may read). */
export async function readSteps(tx: Tx): Promise<AscendStep[]> {
  const rows = await tx.query<StepRow & Record<string, unknown>>(
    `select key, position, stage::text as stage, grade, title, short_label, description,
            family_line, routes
       from public.ascend_steps order by position`,
  );
  return rows
    .filter((r) => (ASCEND_STEP_KEYS as readonly string[]).includes(r.key))
    .map((r) => ({
      key: r.key as AscendStepKey,
      position: r.position,
      stage: r.stage as AscendStep["stage"],
      grade: r.grade,
      title: r.title,
      shortLabel: r.short_label,
      description: r.description,
      familyLine: r.family_line,
      routes: r.routes,
    }));
}

const toRecord = (r: RecordRow): AscendRecord => ({
  id: r.id,
  step: r.step_key as AscendStepKey,
  kind: r.kind as AscendKind,
  route: (ASCEND_ROUTES as readonly string[]).includes(r.route ?? "")
    ? (r.route as AscendRoute)
    : null,
  note: r.note,
  on: r.occurred_on,
  byStudent: r.by_student,
});

async function readRecords(tx: Tx, studentIds: string[]): Promise<RecordRow[]> {
  if (studentIds.length === 0) return [];
  return tx.query<RecordRow & Record<string, unknown>>(
    `select id, student_id, step_key, kind::text as kind, route::text as route, note,
            occurred_on::text as occurred_on, by_student
       from public.ascend_records where student_id = any($1::uuid[])
      order by occurred_on, created_at, id`,
    [studentIds],
  );
}

/** One Global Secondary student, as an Ascend screen names them. */
export interface AscendStudent {
  id: string;
  firstName: string;
  shortName: string;
  sectionId: string;
  sectionName: string;
  stage: Stage;
  grade: number | null;
  tutorName: string | null;
}

export interface AscendView {
  student: AscendStudent;
  steps: AscendStep[];
  records: AscendRecord[];
  path: AscendPath;
}

interface StudentRow {
  id: string;
  first_name: string;
  last_name: string;
  section_id: string;
  section_name: string;
  stage: Stage;
  grade_label: string;
  tutor_name: string | null;
}

const STUDENT_SQL = `
  select st.id, st.first_name, st.last_name, s.id as section_id, s.name as section_name,
         s.stage::text as stage, s.grade_label, t.display_name as tutor_name
    from public.students st
    join public.sections s on s.id = st.section_id
    left join public.staff t on t.id = s.tutor_staff_id`;

const toStudent = (r: StudentRow): AscendStudent => ({
  id: r.id,
  firstName: r.first_name,
  shortName: studentShortName(r.first_name, r.last_name),
  sectionId: r.section_id,
  sectionName: r.section_name,
  stage: r.stage,
  grade: gsGrade(r.stage, r.grade_label),
  tutorName: r.tutor_name,
});

/**
 * One student's path, read as `actor`. Null when RLS hides the student or they are not in
 * Global Secondary. For staff, records appear only for the tutor of the student's section.
 */
export async function loadAscend(actor: Actor, studentId: string): Promise<AscendView | null> {
  if (actor.kind === "anonymous") return null;
  return withActor(actor, async (tx) => {
    const row = await tx.maybeOne<StudentRow & Record<string, unknown>>(
      `${STUDENT_SQL} where st.id = $1`,
      [studentId],
    );
    if (!row || row.stage !== "global_secondary") return null;
    const student = toStudent(row);
    const [steps, rows] = await Promise.all([readSteps(tx), readRecords(tx, [student.id])]);
    const records = rows.map(toRecord);
    return { student, steps, records, path: shapeAscendPath(steps, records, student.grade) };
  });
}

/** Whether the staff member tutors this student (the only staff who read Ascend records). */
export async function tutorsStudent(actor: Actor, studentId: string): Promise<boolean> {
  if (actor.kind !== "staff") return false;
  return withActor(actor, async (tx) => {
    const r = await tx.one<{ ok: boolean }>(
      "select $1::uuid in (select app.ascend_tutored_student_ids()) as ok",
      [studentId],
    );
    return r.ok;
  });
}

/** A Global Secondary section the tutor looks after, with each student's path. */
export interface SectionAscend {
  id: string;
  name: string;
  grade: number | null;
  steps: AscendStep[];
  students: { student: AscendStudent; path: AscendPath }[];
}

/**
 * The Global Secondary sections the staff member tutors, with every student's path, sorted
 * by first name (a list, not a ranking). Empty for anyone who tutors no such section.
 */
export async function loadTutorSections(actor: Actor): Promise<SectionAscend[]> {
  if (actor.kind !== "staff") return [];
  return withActor(actor, async (tx) => {
    const rows = await tx.query<StudentRow & Record<string, unknown>>(
      `${STUDENT_SQL}
        where st.id in (select app.ascend_tutored_student_ids())
          and s.stage = 'global_secondary' and st.active
        order by s.name, st.first_name, st.last_name`,
    );
    if (rows.length === 0) return [];
    const [steps, recordRows] = await Promise.all([
      readSteps(tx),
      readRecords(
        tx,
        rows.map((r) => r.id),
      ),
    ]);
    const bySection = new Map<string, SectionAscend>();
    for (const r of rows) {
      const student = toStudent(r);
      const records = recordRows.filter((x) => x.student_id === r.id).map(toRecord);
      const section = bySection.get(r.section_id) ?? {
        id: r.section_id,
        name: r.section_name,
        grade: student.grade,
        steps,
        students: [],
      };
      section.students.push({ student, path: shapeAscendPath(steps, records, student.grade) });
      bySection.set(r.section_id, section);
    }
    return [...bySection.values()];
  });
}

/** Counts for coordination and leadership (app.ascend_counts): whole numbers only. */
export interface AscendCounts {
  steps: AscendStep[];
  total: number;
  byStep: Record<string, number>;
  explored: Record<AscendRoute, number>;
  decided: Record<AscendRoute, number>;
  undecided: number;
}

export async function loadAscendCounts(actor: Actor): Promise<AscendCounts | null> {
  if (actor.kind !== "staff" || !["coordinator", "leadership"].includes(actor.role)) return null;
  return withActor(actor, async (tx) => {
    const [steps, rows] = await Promise.all([
      readSteps(tx),
      tx.query<{ dimension: string; key: string; students: number }>(
        "select dimension, key, students from app.ascend_counts()",
      ),
    ]);
    const pick = (dimension: string) =>
      Object.fromEntries(
        rows.filter((r) => r.dimension === dimension).map((r) => [r.key, Number(r.students)]),
      );
    const zero = () =>
      Object.fromEntries(ASCEND_ROUTES.map((r) => [r, 0])) as Record<AscendRoute, number>;
    return {
      steps,
      total: Number(rows.find((r) => r.dimension === "total")?.students ?? 0),
      byStep: pick("paso"),
      explored: { ...zero(), ...pick("ruta") },
      decided: { ...zero(), ...pick("decision") },
      undecided: Number(rows.find((r) => r.dimension === "sin_decision")?.students ?? 0),
    };
  });
}
