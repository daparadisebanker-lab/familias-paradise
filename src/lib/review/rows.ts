import type { ReviewData, ReviewRow } from "./types";

/** Pure helpers over review rows, shared by the server loader and the client board. */
export function countRows(rows: ReviewRow[]): ReviewData["counts"] {
  const c = { ready: 0, flagged: 0, hard: 0, approved: 0, pending: 0 };
  for (const r of rows) {
    if (r.state === "lista") c.ready += 1;
    if (r.state === "por_revisar") c.flagged += 1;
    if (r.state === "la_escribe_usted") c.hard += 1;
    if (r.state === "aprobada") c.approved += 1;
    if (
      ["lista", "por_revisar", "la_escribe_usted", "aprobar_de_nuevo", "en_borrador"].includes(
        r.state,
      )
    )
      c.pending += 1;
  }
  return c;
}

/** Windows a bulk approval may include: they pass every check and nobody must look first. */
export function bulkEligible(rows: ReviewRow[]): ReviewRow[] {
  return rows.filter((r) => r.state === "lista" && r.windowId !== "" && r.flags.length === 0);
}

/** Rows that still need the tutor, in list order (for "Siguiente estudiante"). */
export function needsTutor(row: ReviewRow): boolean {
  return ["lista", "por_revisar", "la_escribe_usted", "aprobar_de_nuevo"].includes(row.state);
}

export const rowKey = (r: Pick<ReviewRow, "windowId" | "studentId">) =>
  r.windowId || `s:${r.studentId}`;
