import "server-only";

import { z } from "zod";

import { withActor, type Actor, type Tx } from "@/lib/db";
import { unitsInWeek } from "@/lib/syllabus/model";
import type { Stage } from "@/lib/domain/enums";

import { bimesterOfWeek, isBimester, type Bimester } from "./bimesters";
import { GRADING_SCALE, scaleLevel } from "./scale";

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const subjectId = z
  .string()
  .regex(/^(early_years|global_primary|global_secondary):[1-6]:[a-z]{3}$/, "Elija un curso.");
const scaleValue = z
  .string()
  .refine((v) => GRADING_SCALE.levels.some((l) => l.value === v), "Elija un valor de la escala.");

/** A teacher's evidence entry (DESIGN_GUIDE §6: a fact someone could have seen). */
export const evidenceInput = z.object({
  studentId: z.uuid(),
  subjectId,
  statementId: z.string().min(3).max(120).nullable().optional(),
  bimester: z.number().int().min(1).max(4),
  observedOn: isoDay,
  what: z
    .string()
    .trim()
    .min(3, "Escriba qué hizo, en una frase.")
    .max(280, "Hasta 280 caracteres."),
  scaleValue: scaleValue.nullable().optional(),
});
export type EvidenceInput = z.infer<typeof evidenceInput>;

/** A bimester result on the scale in use. */
export const resultInput = z.object({
  studentId: z.uuid(),
  subjectId,
  bimester: z.number().int().min(1).max(4),
  scaleValue,
  note: z.string().trim().max(280, "Hasta 280 caracteres.").nullable().optional(),
});
export type ResultInput = z.infer<typeof resultInput>;

export async function addEvidence(
  actor: Actor,
  input: EvidenceInput,
  now: Date,
): Promise<{ id: string }> {
  const d = evidenceInput.parse(input);
  return withActor(actor, async (tx) => {
    const row = await tx.one<{ id: string }>(
      `insert into public.learning_evidence
         (student_id, subject_id, statement_id, bimester, observed_on, what, scale_id, scale_value,
          recorded_by, recorded_at)
       values ($1, $2, $3, $4, $5::date, $6, $7, $8, auth.uid(), $9::timestamptz)
       returning id`,
      [
        d.studentId,
        d.subjectId,
        d.statementId ?? null,
        d.bimester,
        d.observedOn,
        d.what,
        d.scaleValue ? GRADING_SCALE.id : null,
        d.scaleValue ?? null,
        now.toISOString(),
      ],
    );
    await tx.query("select app.audit($1, 'learning_evidence', $2, $3::jsonb)", [
      "learning.evidence_added",
      row.id,
      JSON.stringify({ subject: d.subjectId, bimester: d.bimester, scaled: !!d.scaleValue }),
    ]);
    return row;
  });
}

export async function setResult(
  actor: Actor,
  input: ResultInput,
  now: Date,
): Promise<{ id: string }> {
  const d = resultInput.parse(input);
  return withActor(actor, async (tx) => {
    const row = await tx.one<{ id: string }>(
      `insert into public.learning_results
         (student_id, subject_id, bimester, scale_id, scale_value, note, recorded_by, recorded_at)
       values ($1, $2, $3, $4, $5, $6, auth.uid(), $7::timestamptz)
       on conflict (student_id, subject_id, bimester) do update
         set scale_id = excluded.scale_id, scale_value = excluded.scale_value,
             note = excluded.note, recorded_by = excluded.recorded_by,
             recorded_at = excluded.recorded_at
       returning id`,
      [
        d.studentId,
        d.subjectId,
        d.bimester,
        GRADING_SCALE.id,
        d.scaleValue,
        d.note || null,
        now.toISOString(),
      ],
    );
    await tx.query("select app.audit($1, 'learning_results', $2, $3::jsonb)", [
      "learning.result_set",
      row.id,
      JSON.stringify({ subject: d.subjectId, bimester: d.bimester }),
    ]);
    return row;
  });
}

// ── Reading ──────────────────────────────────────────────────────────────────────────

export interface SchoolNow {
  today: string;
  week: number | null;
  bimester: Bimester;
}

/** Today's school week and bimester (the last week begun, between weeks). */
export async function schoolNow(tx: Tx, today: string): Promise<SchoolNow> {
  const w = await tx.maybeOne<{ number: number }>(
    `select number from public.weeks where starts_on <= $1::date
      order by starts_on desc limit 1`,
    [today],
  );
  return { today, week: w?.number ?? null, bimester: bimesterOfWeek(w?.number ?? 1) };
}

export interface EvidenceView {
  id: string;
  what: string;
  observedOn: string;
  bimester: Bimester;
  statementId: string | null;
  scale: { value: string; name: string } | null;
  recordedBy: string | null;
  recordedAt: Date;
}

export interface ResultView {
  bimester: Bimester;
  value: string;
  name: string;
  step: number;
  of: number;
  scaleLabel: string;
  note: string | null;
  recordedBy: string | null;
  recordedAt: Date;
}

export interface WorkedExample {
  id: string;
  title: string;
  why: string | null;
  when: string | null;
  bimesters: number[];
  source: string;
}

export interface StatementView {
  id: string;
  text: string;
  phase: string | null;
  source: string;
  evidence: EvidenceView[];
}

export interface SubjectView {
  id: string;
  key: string;
  name: string;
  hoursPerWeek: number | null;
  englishTarget: string | null;
  fromSyllabus2026: boolean;
  summary: string;
  source: string;
  /** This week's units of the published syllabus (SW-08), short: never how it is assessed. */
  unitsNow: { title: string; canDo: string[]; source: string }[];
  /** «Trabajado en 2026» examples placed in this bimester, and in the next one. */
  workedNow: WorkedExample[];
  workedNext: WorkedExample[];
  /** «Lo que ya puede hacer», each with the evidence recorded for it. */
  statements: StatementView[];
  /** Every evidence entry, newest first. */
  evidence: EvidenceView[];
  results: ResultView[];
  evidenceByBimester: [number, number, number, number];
}

export interface LearningView {
  student: {
    id: string;
    firstName: string;
    stage: Stage;
    sectionName: string;
    gradeLabel: string;
    schoolYear: number;
  };
  now: SchoolNow;
  subjects: SubjectView[];
  /** The newest record of any kind, for «Actualizado». */
  lastRecordedAt: Date | null;
}

type SubjectRow = {
  id: string;
  area_key: string;
  name: string;
  hours_per_week: number | null;
  english_target: string | null;
  from_syllabus_2026: boolean;
  summary: string;
  source: string;
};
type StatementRow = {
  id: string;
  subject_id: string;
  kind: "puede_hacer" | "trabajado_2026";
  text: string;
  phase: string | null;
  detail: string | null;
  when_label: string | null;
  bimesters: number[] | string;
  source: string;
};
type EvidenceRow = {
  id: string;
  subject_id: string;
  statement_id: string | null;
  bimester: number;
  observed_on: string;
  what: string;
  scale_id: string | null;
  scale_value: string | null;
  recorded_by: string | null;
  recorded_at: Date | string;
};
type ResultRow = {
  subject_id: string;
  bimester: number;
  scale_id: string;
  scale_value: string;
  note: string | null;
  recorded_by: string | null;
  recorded_at: Date | string;
};

const bimesterOrOne = (n: number): Bimester => (isBimester(n) ? n : 1);

/** Postgres arrays come back as arrays (PGlite) or "{1,2}" strings: read both. */
function intArray(v: number[] | string): number[] {
  if (Array.isArray(v)) return v.map(Number);
  return v.replace(/[{}]/g, "").split(",").filter(Boolean).map(Number);
}

/** Pure: the per-subject view from the rows (unit tested). */
/** A unit of a published syllabus, as app.family_syllabus gives it (migration 1005). */
type UnitRow = {
  subject_id: string;
  bimester: number;
  title: string;
  from_week: number | null;
  to_week: number | null;
  can_do: string[];
  is_example: boolean;
};

export function buildSubjects(
  subjects: readonly SubjectRow[],
  statements: readonly StatementRow[],
  units: readonly UnitRow[],
  evidence: readonly EvidenceRow[],
  results: readonly ResultRow[],
  bimester: Bimester,
  week: number | null = null,
): SubjectView[] {
  return subjects.map((s) => {
    const ev: EvidenceView[] = evidence
      .filter((e) => e.subject_id === s.id)
      .map((e) => {
        const lvl = e.scale_id && e.scale_value ? scaleLevel(e.scale_id, e.scale_value) : null;
        return {
          id: e.id,
          what: e.what,
          observedOn: e.observed_on,
          bimester: bimesterOrOne(e.bimester),
          statementId: e.statement_id,
          scale: lvl ? { value: lvl.level.value, name: lvl.level.name } : null,
          recordedBy: e.recorded_by,
          recordedAt: new Date(e.recorded_at),
        };
      })
      .sort((a, b) =>
        a.observedOn === b.observedOn
          ? b.recordedAt.getTime() - a.recordedAt.getTime()
          : a.observedOn < b.observedOn
            ? 1
            : -1,
      );
    const mine = statements.filter((x) => x.subject_id === s.id);
    const worked = mine
      .filter((x) => x.kind === "trabajado_2026")
      .map((x) => ({
        id: x.id,
        title: x.text,
        why: x.detail,
        when: x.when_label,
        bimesters: intArray(x.bimesters),
        source: x.source,
      }));
    const byBimester: [number, number, number, number] = [0, 0, 0, 0];
    for (const e of ev) byBimester[e.bimester - 1] = (byBimester[e.bimester - 1] ?? 0) + 1;
    return {
      id: s.id,
      key: s.area_key,
      name: s.name,
      hoursPerWeek: s.hours_per_week,
      englishTarget: s.english_target,
      fromSyllabus2026: s.from_syllabus_2026,
      summary: s.summary,
      source: s.source,
      unitsNow: unitsInWeek(
        units.filter((u) => u.subject_id === s.id && u.bimester === bimester),
        bimester,
        week ?? 1,
      ).map((u) => ({
        title: u.title,
        canDo: u.can_do,
        source: u.is_example ? "Sílabo de ejemplo" : "Del sílabo del curso",
      })),
      workedNow: worked.filter((w) => w.bimesters.includes(bimester)),
      workedNext: bimester < 4 ? worked.filter((w) => w.bimesters.includes(bimester + 1)) : [],
      statements: mine
        .filter((x) => x.kind === "puede_hacer")
        .map((x) => ({
          id: x.id,
          text: x.text,
          phase: x.phase,
          source: x.source,
          evidence: ev.filter((e) => e.statementId === x.id),
        })),
      evidence: ev,
      results: results
        .filter((r) => r.subject_id === s.id)
        .flatMap((r) => {
          const lvl = scaleLevel(r.scale_id, r.scale_value);
          if (!lvl) return [];
          return [
            {
              bimester: bimesterOrOne(r.bimester),
              value: lvl.level.value,
              name: lvl.level.name,
              step: lvl.step,
              of: lvl.of,
              scaleLabel: lvl.scale.label,
              note: r.note,
              recordedBy: r.recorded_by,
              recordedAt: new Date(r.recorded_at),
            },
          ];
        })
        .sort((a, b) => a.bimester - b.bimester),
      evidenceByBimester: byBimester,
    };
  });
}

/**
 * Aprendizajes for one student, read as the actor (the family, the student, or staff of the
 * section: RLS decides; null when the actor may not read the student). Curriculum from the
 * reference tables; evidence and results from the records.
 */
export async function loadLearning(
  actor: Actor,
  studentId: string,
  today: string,
): Promise<LearningView | null> {
  return withActor(actor, async (tx) => {
    const st = await tx.maybeOne<{
      id: string;
      first_name: string;
      stage: Stage;
      section_name: string;
      grade_label: string;
      school_year: number;
    }>(
      `select st.id, st.first_name, s.stage, s.name as section_name, s.grade_label, s.school_year
         from public.students st join public.sections s on s.id = st.section_id
        where st.id = $1`,
      [studentId],
    );
    if (!st) return null;
    const now = await schoolNow(tx, today);
    const subjects = await tx.query<SubjectRow>(
      `select id, area_key, name, hours_per_week, english_target, from_syllabus_2026, summary, source
         from public.curriculum_subjects
        where stage = $1 and grade = app.section_grade($2) order by position`,
      [st.stage, st.grade_label],
    );
    const ids = subjects.map((s) => s.id);
    const [statements, units, evidence, results] = await Promise.all([
      tx.query<StatementRow>(
        `select id, subject_id, kind, text, phase, detail, when_label, bimesters, source
           from public.curriculum_statements where subject_id = any($1::text[])
          order by subject_id, kind, position`,
        [ids],
      ),
      tx.query<UnitRow>(
        `select subject_id, bimester, title, from_week, to_week, can_do, is_example
           from app.family_syllabus($1) order by subject_id, bimester, "position"`,
        [studentId],
      ),
      tx.query<EvidenceRow>(
        `select e.id, e.subject_id, e.statement_id, e.bimester, e.observed_on::text as observed_on,
                e.what, e.scale_id, e.scale_value, sf.display_name as recorded_by, e.recorded_at
           from public.learning_evidence e left join public.staff sf on sf.id = e.recorded_by
          where e.student_id = $1`,
        [studentId],
      ),
      tx.query<ResultRow>(
        `select r.subject_id, r.bimester, r.scale_id, r.scale_value, r.note,
                sf.display_name as recorded_by, r.recorded_at
           from public.learning_results r left join public.staff sf on sf.id = r.recorded_by
          where r.student_id = $1`,
        [studentId],
      ),
    ]);
    const stamps = [...evidence, ...results].map((r) => new Date(r.recorded_at).getTime());
    return {
      student: {
        id: st.id,
        firstName: st.first_name,
        stage: st.stage,
        sectionName: st.section_name,
        gradeLabel: st.grade_label,
        schoolYear: st.school_year,
      },
      now,
      subjects: buildSubjects(
        subjects,
        statements,
        units,
        evidence,
        results,
        now.bimester,
        now.week,
      ),
      lastRecordedAt: stamps.length ? new Date(Math.max(...stamps)) : null,
    };
  });
}

// ── The teacher's form ───────────────────────────────────────────────────────────────

export interface TeacherLearningContext {
  section: { id: string; name: string; stage: Stage; gradeLabel: string };
  students: { id: string; firstName: string; lastName: string }[];
  subjects: { id: string; name: string }[];
  statements: { id: string; text: string }[];
  now: SchoolNow;
  recent: (EvidenceView & { subject: string })[];
  results: (ResultView & { subject: string })[];
}

/** What the teacher's form needs: their section's students and subjects, and recent records. */
export async function loadTeacherLearning(
  actor: Actor,
  sectionId: string,
  studentId: string | null,
  subject: string | null,
  today: string,
): Promise<TeacherLearningContext | null> {
  return withActor(actor, async (tx) => {
    const section = await tx.maybeOne<{
      id: string;
      name: string;
      stage: Stage;
      grade_label: string;
    }>(
      `select id, name, stage, grade_label from public.sections
        where id = $1 and id in (select app.my_section_ids())`,
      [sectionId],
    );
    if (!section) return null;
    const now = await schoolNow(tx, today);
    const students = await tx.query<{ id: string; first_name: string; last_name: string }>(
      `select id, first_name, last_name from public.students
        where section_id = $1 and active order by first_name, last_name`,
      [sectionId],
    );
    const subjects = await tx.query<{ id: string; name: string }>(
      `select id, name from public.curriculum_subjects
        where stage = $1 and grade = app.section_grade($2) order by position`,
      [section.stage, section.grade_label],
    );
    const chosen = subjects.find((s) => s.id === subject) ?? null;
    const statements = chosen
      ? await tx.query<{ id: string; text: string }>(
          `select id, text from public.curriculum_statements
            where subject_id = $1 and kind = 'puede_hacer' order by position`,
          [chosen.id],
        )
      : [];
    const student = students.find((s) => s.id === studentId) ?? null;
    let recent: TeacherLearningContext["recent"] = [];
    let results: TeacherLearningContext["results"] = [];
    if (student) {
      const ev = await tx.query<EvidenceRow & { subject: string }>(
        `select e.id, e.subject_id, e.statement_id, e.bimester, e.observed_on::text as observed_on,
                e.what, e.scale_id, e.scale_value, sf.display_name as recorded_by, e.recorded_at,
                c.name as subject
           from public.learning_evidence e
           join public.curriculum_subjects c on c.id = e.subject_id
           left join public.staff sf on sf.id = e.recorded_by
          where e.student_id = $1 and ($2::text is null or e.subject_id = $2)
          order by e.recorded_at desc limit 5`,
        [student.id, chosen?.id ?? null],
      );
      const rs = await tx.query<ResultRow & { subject: string }>(
        `select r.subject_id, r.bimester, r.scale_id, r.scale_value, r.note,
                sf.display_name as recorded_by, r.recorded_at, c.name as subject
           from public.learning_results r
           join public.curriculum_subjects c on c.id = r.subject_id
           left join public.staff sf on sf.id = r.recorded_by
          where r.student_id = $1 and ($2::text is null or r.subject_id = $2)
          order by c.position, r.bimester`,
        [student.id, chosen?.id ?? null],
      );
      const built = buildSubjects(
        subjects.map((s) => ({
          id: s.id,
          area_key: "",
          name: s.name,
          hours_per_week: null,
          english_target: null,
          from_syllabus_2026: true,
          summary: "",
          source: "",
        })),
        [],
        [],
        ev,
        rs,
        now.bimester,
      );
      recent = built
        .flatMap((b) => b.evidence.map((e) => ({ ...e, subject: b.name })))
        .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())
        .slice(0, 5);
      results = built.flatMap((b) => b.results.map((r) => ({ ...r, subject: b.name })));
    }
    return {
      section: {
        id: section.id,
        name: section.name,
        stage: section.stage,
        gradeLabel: section.grade_label,
      },
      students: students.map((s) => ({ id: s.id, firstName: s.first_name, lastName: s.last_name })),
      subjects,
      statements,
      now,
      recent,
      results,
    };
  });
}
