import type { Tx } from "@/lib/db";

import type { ParseIssue, SyllabusFile } from "./format";

/**
 * Syllabus loader (E3-03). Plans every change first (insert, update, unchanged), refuses
 * the whole file if any section is unknown, and writes nothing on a dry run. Units already
 * in the database but not in the file are reported, never deleted: a draft may cite them.
 * Upsert key: (section, area, bimester, unit).
 */
export interface LoadPlanRow {
  section: string;
  area: string;
  bimester: number;
  unit: number;
  title: string;
  action: "insert" | "update" | "unchanged";
}

export interface LoadReport {
  ok: boolean;
  dryRun: boolean;
  issues: ParseIssue[];
  plan: LoadPlanRow[];
  notInFile: { section: string; area: string; bimester: number; unit: number }[];
  counts: { insert: number; update: number; unchanged: number };
}

type DbUnit = {
  id: string;
  area: string;
  bimester: number;
  unit: number;
  title: string;
  outcomes: unknown;
  starts_on: string | null;
  ends_on: string | null;
};

const same = (a: DbUnit, u: SyllabusFile["sections"][number]["units"][number]) =>
  a.title === u.title &&
  (a.starts_on ?? null) === (u.starts_on ?? null) &&
  (a.ends_on ?? null) === (u.ends_on ?? null) &&
  JSON.stringify(a.outcomes) === JSON.stringify(u.outcomes);

export async function loadSyllabus(
  tx: Tx,
  file: SyllabusFile,
  options: { dryRun: boolean },
): Promise<LoadReport> {
  const issues: ParseIssue[] = [];
  const plan: LoadPlanRow[] = [];
  const notInFile: LoadReport["notInFile"] = [];
  const writes: (() => Promise<unknown>)[] = [];

  for (const [si, s] of file.sections.entries()) {
    const section = await tx.maybeOne<{ id: string }>(
      "select id from public.sections where school_year = $1 and name = $2",
      [file.school_year, s.section],
    );
    if (!section) {
      issues.push({
        path: `sections.${si}.section`,
        message: `No existe la sección «${s.section}» en ${file.school_year}.`,
      });
      continue;
    }
    const existing = await tx.query<DbUnit>(
      `select id, area, bimester, unit, title, outcomes,
              to_char(starts_on, 'YYYY-MM-DD') as starts_on, to_char(ends_on, 'YYYY-MM-DD') as ends_on
         from public.syllabus_units where section_id = $1`,
      [section.id],
    );
    const byKey = new Map(existing.map((e) => [`${e.area}|${e.bimester}|${e.unit}`, e]));
    const inFile = new Set<string>();
    for (const u of s.units) {
      const key = `${u.area}|${u.bimester}|${u.unit}`;
      inFile.add(key);
      const prev = byKey.get(key);
      const action = !prev ? "insert" : same(prev, u) ? "unchanged" : "update";
      plan.push({
        section: s.section,
        area: u.area,
        bimester: u.bimester,
        unit: u.unit,
        title: u.title,
        action,
      });
      if (action === "unchanged") continue;
      writes.push(() =>
        tx.query(
          `insert into public.syllabus_units (section_id, area, bimester, unit, title, outcomes, starts_on, ends_on)
           values ($1, $2, $3, $4, $5, $6::jsonb, $7::date, $8::date)
           on conflict (section_id, area, bimester, unit) do update
             set title = excluded.title, outcomes = excluded.outcomes,
                 starts_on = excluded.starts_on, ends_on = excluded.ends_on`,
          [
            section.id,
            u.area,
            u.bimester,
            u.unit,
            u.title,
            JSON.stringify(u.outcomes),
            u.starts_on ?? null,
            u.ends_on ?? null,
          ],
        ),
      );
    }
    for (const e of existing) {
      if (!inFile.has(`${e.area}|${e.bimester}|${e.unit}`)) {
        notInFile.push({ section: s.section, area: e.area, bimester: e.bimester, unit: e.unit });
      }
    }
  }

  const counts = {
    insert: plan.filter((p) => p.action === "insert").length,
    update: plan.filter((p) => p.action === "update").length,
    unchanged: plan.filter((p) => p.action === "unchanged").length,
  };
  const ok = issues.length === 0;
  if (ok && !options.dryRun) {
    for (const w of writes) await w();
  }
  return { ok, dryRun: options.dryRun, issues, plan, notInFile, counts };
}
