import type { WindowCheck } from "@/lib/domain/enums";

import type { CheckFlag } from "@/lib/drafting/checks";

/**
 * How the review presents the checks. The checks themselves belong to Drafting
 * (`runWindowChecks` in src/lib/drafting/checks.ts): the review re-runs them on a tutor's
 * edit through `recheckWindow` (src/lib/drafting/recheck.ts) and keeps no rules of its own.
 */
export type CheckFailure = CheckFlag;

/** The three checks the review list shows as squares (V08: Hecho · Apr. · Preg.). */
export const LIST_CHECKS = ["hecho_concreto", "aprendizaje_vinculado", "pregunta_abierta"] as const;
export type ListCheck = (typeof LIST_CHECKS)[number];

export const CHECK_LABEL: Record<WindowCheck, string> = {
  hecho_concreto: "Hecho concreto",
  aprendizaje_vinculado: "Aprendizaje vinculado",
  pregunta_abierta: "Pregunta abierta",
  otro_estudiante: "Solo este estudiante",
  tema_sensible: "Tema sensible",
};

export const CHECK_SHORT: Record<ListCheck, string> = {
  hecho_concreto: "Hecho",
  aprendizaje_vinculado: "Apr.",
  pregunta_abierta: "Preg.",
};

/**
 * What accepting a flag's suggestion does. Only a rewrite of the moment (another student
 * named) or of the question can be accepted as is; the rest need the tutor: re-record,
 * edit, or mark the week as hard.
 */
export type SuggestionKind =
  "replace_moment" | "replace_question" | "rerecord" | "hard_week" | "edit";

export function suggestionKind(check: WindowCheck, suggestion: string | null): SuggestionKind {
  if (check === "tema_sensible") return "hard_week";
  if (check === "hecho_concreto") return "rerecord";
  if (check === "otro_estudiante" && suggestion && !suggestion.trim().endsWith("?"))
    return "replace_moment";
  if (check === "pregunta_abierta" && suggestion?.trim().endsWith("?")) return "replace_question";
  return "edit";
}
