/**
 * The curriculum reference as data (content/curriculum/*.json, converted from the public
 * website's files by scripts/academics/convert-curriculum.ts). Each item names its source.
 * `curriculumRows()` flattens it into the rows of public.curriculum_* (migration 0020);
 * the seed loads them, and `loadCurriculum(tx)` re-loads them on any database.
 */
import type { Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";

import earlyYears from "../../../content/curriculum/early-years.json";
import globalPrimary from "../../../content/curriculum/global-primary.json";
import globalSecondary from "../../../content/curriculum/global-secondary.json";

export type Phase = "inicia" | "practica" | "consolida" | "al_cerrar";

export interface CurriculumStatement {
  id: string;
  text: string;
  phase?: Phase | string;
  source: string;
}

export interface CurriculumExample {
  id: string;
  title: string;
  why: string;
  when: string;
  bimesters: number[];
  label: "Trabajado en 2026" | string;
  source: string;
}

export interface CurriculumSubject {
  id: string;
  key: string;
  name: string;
  position: number;
  fromSyllabus2026: boolean;
  hoursPerWeek: number | null;
  englishTarget: string | null;
  summary: string;
  summarySource: string;
  canDo: CurriculumStatement[];
  units: { id: string; bimester: number; title: string; source: string }[];
  worked2026: CurriculumExample[];
}

export interface CurriculumGrade {
  grade: number;
  label: string;
  summary: { text: string; source: string } | null;
  subjects: CurriculumSubject[];
}

export interface CurriculumFile {
  _note: string;
  stage: Stage | string;
  convertedFrom: string;
  grades: CurriculumGrade[];
}

export const CURRICULUM: readonly CurriculumFile[] = [
  earlyYears as CurriculumFile,
  globalPrimary as CurriculumFile,
  globalSecondary as CurriculumFile,
];

/** Spanish names of the Early Years phases, as the family reads them. */
export const PHASE_LABEL: Record<Phase, string> = {
  inicia: "Al empezar",
  practica: "Luego practica",
  consolida: "Consolida",
  al_cerrar: "Al cerrar el año",
};

/** The subjects of one grade of one stage, in the website's order. */
export function subjectsOf(stage: Stage, grade: number): CurriculumSubject[] {
  return (
    CURRICULUM.find((f) => f.stage === stage)?.grades.find((g) => g.grade === grade)?.subjects ?? []
  );
}

export interface CurriculumRows {
  subjects: Record<string, unknown>[];
  units: Record<string, unknown>[];
  statements: Record<string, unknown>[];
}

/** Every row of public.curriculum_subjects / _units / _statements. Pure. */
export function curriculumRows(files: readonly CurriculumFile[] = CURRICULUM): CurriculumRows {
  const rows: CurriculumRows = { subjects: [], units: [], statements: [] };
  for (const file of files) {
    for (const g of file.grades) {
      for (const s of g.subjects) {
        rows.subjects.push({
          id: s.id,
          stage: file.stage,
          grade: g.grade,
          area_key: s.key,
          name: s.name,
          position: s.position,
          hours_per_week: s.hoursPerWeek,
          english_target: s.englishTarget,
          summary: s.summary,
          from_syllabus_2026: s.fromSyllabus2026,
          source: s.summarySource,
        });
        s.units.forEach((u, i) =>
          rows.units.push({
            id: u.id,
            subject_id: s.id,
            bimester: u.bimester,
            position: i + 1,
            title: u.title,
            source: u.source,
          }),
        );
        s.canDo.forEach((c, i) =>
          rows.statements.push({
            id: c.id,
            subject_id: s.id,
            kind: "puede_hacer",
            position: i + 1,
            text: c.text,
            phase: c.phase ?? null,
            detail: null,
            when_label: null,
            bimesters: "{}",
            source: c.source,
          }),
        );
        s.worked2026.forEach((e, i) =>
          rows.statements.push({
            id: e.id,
            subject_id: s.id,
            kind: "trabajado_2026",
            position: i + 1,
            text: e.title,
            phase: null,
            detail: e.why,
            when_label: e.when,
            bimesters: `{${e.bimesters.join(",")}}`,
            source: e.source,
          }),
        );
      }
    }
  }
  return rows;
}

/**
 * Load (or refresh) the curriculum reference from the data files. Runs as the system (the
 * tables have no write policy for anyone signed in). Upserts by id; rows that left the
 * files are kept (records may point at them).
 */
export async function loadCurriculum(tx: Tx, files: readonly CurriculumFile[] = CURRICULUM) {
  const rows = curriculumRows(files);
  await tx.query(
    `insert into public.curriculum_subjects
       (id, stage, grade, area_key, name, position, hours_per_week, english_target, summary,
        from_syllabus_2026, source)
     select r.id, r.stage, r.grade, r.area_key, r.name, r.position, r.hours_per_week,
            r.english_target, r.summary, r.from_syllabus_2026, r.source
       from jsonb_to_recordset($1::jsonb) as r(id text, stage public.stage, grade smallint,
            area_key text, name text, position smallint, hours_per_week smallint,
            english_target text, summary text, from_syllabus_2026 boolean, source text)
     on conflict (id) do update set name = excluded.name, position = excluded.position,
       hours_per_week = excluded.hours_per_week, english_target = excluded.english_target,
       summary = excluded.summary, from_syllabus_2026 = excluded.from_syllabus_2026,
       source = excluded.source`,
    [JSON.stringify(rows.subjects)],
  );
  if (rows.units.length > 0) {
    await tx.query(
      `insert into public.curriculum_units (id, subject_id, bimester, position, title, source)
       select r.id, r.subject_id, r.bimester, r.position, r.title, r.source
         from jsonb_to_recordset($1::jsonb) as r(id text, subject_id text, bimester smallint,
              position smallint, title text, source text)
       on conflict (id) do update set bimester = excluded.bimester, position = excluded.position,
         title = excluded.title, source = excluded.source`,
      [JSON.stringify(rows.units)],
    );
  }
  await tx.query(
    `insert into public.curriculum_statements
       (id, subject_id, kind, position, text, phase, detail, when_label, bimesters, source)
     select r.id, r.subject_id, r.kind, r.position, r.text, r.phase, r.detail, r.when_label,
            r.bimesters::smallint[], r.source
       from jsonb_to_recordset($1::jsonb) as r(id text, subject_id text, kind text,
            position smallint, text text, phase text, detail text, when_label text,
            bimesters text, source text)
     on conflict (id) do update set kind = excluded.kind, position = excluded.position,
       text = excluded.text, phase = excluded.phase, detail = excluded.detail,
       when_label = excluded.when_label, bimesters = excluded.bimesters, source = excluded.source`,
    [JSON.stringify(rows.statements)],
  );
  return {
    subjects: rows.subjects.length,
    units: rows.units.length,
    statements: rows.statements.length,
  };
}
