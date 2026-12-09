import { seedId } from "@/seed/ids";
import { MAPA_GOALS, RUTA_PRACTICES, SECTIONS, STAFF, SYLLABUS } from "@/seed/data";

import type { DraftContext } from "../core";

/**
 * Builds the drafting context for an evaluation case from the fictional seed, with the
 * same ids the seed writes to the database (so the eval and the pipeline see the same
 * sources). No database: the eval runs in CI in a second.
 */
export function seedContext(
  studentKey: string,
  options: {
    observedOn: string;
    captureId?: string | null;
    studentText?: DraftContext["studentText"];
  },
): DraftContext {
  const section = SECTIONS.find((s) => s.students.some((st) => st.key === studentKey));
  if (!section) throw new Error(`Unknown seed student "${studentKey}"`);
  const student = section.students.find((st) => st.key === studentKey)!;
  const month = Number(options.observedOn.slice(5, 7));
  const ruta = RUTA_PRACTICES.find((r) => r.month === month);
  const units = (SYLLABUS[section.key] ?? []).map((u) => ({
    id: seedId(`syllabus:${section.key}:${u.area}:${u.unit}`),
    area: u.area,
    title: u.title,
    bimester: u.bimester,
    outcomes: u.outcomes.map((text, i) => ({
      code: `${section.key.toUpperCase()}-${u.unit}-${i + 1}`,
      text,
    })),
  }));
  // Current bimester first (week 13 → bimester 2), as the pipeline orders them.
  units.sort((a, b) => b.bimester - a.bimester);
  return {
    captureId:
      options.captureId === undefined ? seedId(`eval-capture:${studentKey}`) : options.captureId,
    windowId: seedId(`eval-window:${studentKey}`),
    studentId: seedId(`student:${studentKey}`),
    firstName: student.first,
    stage: section.stage,
    gradeLabel: section.gradeLabel,
    sectionId: seedId(`section:${section.key}`),
    observedOn: options.observedOn,
    roster: section.students.map((st) => ({
      studentId: seedId(`student:${st.key}`),
      firstName: st.first,
      lastName: st.last,
    })),
    staffFirstNames: STAFF.map((s) =>
      s.displayName.split(/\s+/).find((p) => p.length > 2 && !/^(prof|miss|ps)\.?$/i.test(p)),
    ).filter((x): x is string => Boolean(x)),
    units,
    // E3-04: only goals shared with the family.
    goals: MAPA_GOALS.map((g, i) => ({ g, id: seedId(`goal:${g.student}:${i}`) }))
      .filter(({ g }) => g.student === studentKey && g.shared)
      .map(({ g, id }) => ({ id, question: g.question, text: g.text })),
    ruta: ruta
      ? { id: seedId(`ruta:${ruta.month}`), title: ruta.title, practice: ruta.practice }
      : null,
    studentText: options.studentText ?? null,
  };
}
