import type { Stage } from "@/lib/domain/enums";
import { formatDayMonth, NBSP } from "@/lib/format";

/**
 * Paradise Ascend in the app (migration 0010). The path's steps live in the database
 * (public.ascend_steps, reference data); this file holds the enums the schema declares and
 * the Spanish words the screens use for them. Wording follows the school's website (the
 * Ascend page and the Global Secondary recorrido): Se conoce · Explora · Compara · Decide y
 * postula, and the three places «Tacna, otra ciudad del Perú o el extranjero».
 *
 * Nothing here scores a student. A record says what happened; the path shows what has been
 * done and what comes next.
 */

/** The four stages of the path, by year (public.ascend_stage). */
export const ASCEND_STAGES = ["se_conoce", "explora", "compara", "decide"] as const;
export type AscendStage = (typeof ASCEND_STAGES)[number];

export const ASCEND_STAGE_LABEL: Record<AscendStage, string> = {
  se_conoce: "Se conoce",
  explora: "Explora",
  compara: "Compara",
  decide: "Decide y postula",
};

/** The years of each stage, as the website names them. */
export const ASCEND_STAGE_GRADES: Record<AscendStage, string> = {
  se_conoce: "1.º y 2.º",
  explora: "3.º",
  compara: "4.º",
  decide: "5.º",
};

/** The three routes (public.ascend_route), in the website's order. None ranks above another. */
export const ASCEND_ROUTES = ["tacna", "peru", "extranjero"] as const;
export type AscendRoute = (typeof ASCEND_ROUTES)[number];

export const ASCEND_ROUTE_LABEL: Record<AscendRoute, string> = {
  tacna: "Tacna",
  peru: "Otra ciudad del Perú",
  extranjero: "El extranjero",
};

/** «en Tacna», «en otra ciudad del Perú», «en el extranjero». */
export const ASCEND_ROUTE_IN: Record<AscendRoute, string> = {
  tacna: "en Tacna",
  peru: "en otra ciudad del Perú",
  extranjero: "en el extranjero",
};

/** What a record is (public.ascend_kind). */
export const ASCEND_KINDS = [
  "conversacion",
  "exploracion",
  "evidencia",
  "decision",
  "pregunta",
] as const;
export type AscendKind = (typeof ASCEND_KINDS)[number];

export const ASCEND_KIND_LABEL: Record<AscendKind, string> = {
  conversacion: "Conversación en tutoría",
  exploracion: "Exploración",
  evidencia: "Evidencia",
  decision: "Decisión",
  pregunta: "Pregunta abierta",
};

/** The kinds the student notes themself; the tutor records the others. */
export const STUDENT_KINDS = ["decision", "pregunta"] as const satisfies readonly AscendKind[];
export const TUTOR_KINDS = [
  "conversacion",
  "exploracion",
  "evidencia",
] as const satisfies readonly AscendKind[];

/** Step keys of public.ascend_steps, in order (tests compare them with the table). */
export const ASCEND_STEP_KEYS = [
  "organiza",
  "se_conoce",
  "intereses",
  "profesion",
  "cv",
  "perfil",
  "compara",
  "familia",
  "ensayo",
  "plan",
  "postula",
] as const;
export type AscendStepKey = (typeof ASCEND_STEP_KEYS)[number];

/** One step of the path, as public.ascend_steps holds it. */
export interface AscendStep {
  key: AscendStepKey;
  position: number;
  stage: AscendStage;
  /** The Global Secondary year (1–5). */
  grade: number;
  title: string;
  shortLabel: string;
  description: string;
  familyLine: string | null;
  /** Whether a record on this step may name a route. */
  routes: boolean;
}

/** Limits mirrored from the CHECK constraints (tests compare them). */
export const ASCEND_LIMITS = { note: 200 } as const;

/**
 * The Global Secondary year (1–5) of a section, from its grade label («4.º de secundaria»,
 * the roster's own format). Null outside Global Secondary or when the label has no year.
 */
export function gsGrade(stage: Stage, gradeLabel: string): number | null {
  if (stage !== "global_secondary") return null;
  const m = /^\s*([1-5])\s*\.?\s*[º°o]/.exec(gradeLabel);
  return m ? Number(m[1]) : null;
}

/** «3.º» */
export const gradeWord = (grade: number) => `${grade}.º`;

/** «12 may 2026» for a record's day (YYYY-MM-DD). */
export function formatRecordDate(on: string): string {
  return `${formatDayMonth(`${on}T12:00:00-05:00`)}${NBSP}${on.slice(0, 4)}`;
}
