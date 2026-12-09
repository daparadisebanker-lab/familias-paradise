import type { BehindKind, StageVariant, WindowCheck } from "@/lib/domain/enums";

/**
 * Deterministic checks the review re-runs when a tutor edits a window (spec §5.4, the
 * "deterministic first" half). The model half (nicknames, tone) belongs to Drafting: the
 * review records a `review_requests` row of kind 'revisar' for it. These rules are
 * deliberately simple and explainable; a failure always says why in one line.
 */
export interface CheckInput {
  stageVariant: StageVariant;
  firstName: string;
  moment: string | null;
  childWords?: string | null;
  question: string | null;
  tutorLine?: string | null;
  behind: { kind: BehindKind; text: string }[];
  /** First names of every student in the section (this student included). */
  rosterFirstNames: string[];
}

export interface CheckFailure {
  check: WindowCheck;
  message: string;
  suggestion: string | null;
}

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

const EMPTY_ADJECTIVES =
  /(?<![\p{L}])(muy bien|excelente|genial|bien hecho|buen trabajo|participó activamente|se esforzó mucho|muy bueno|muy buena)(?![\p{L}])/iu;
const SENSITIVE =
  /(?<![\p{L}])(salud|enferm\p{L}*|médic\p{L}*|medic\p{L}*|disciplin\p{L}*|castig\p{L}*|pele\p{L}*|conflicto|divorci\p{L}*|separaci\p{L}*|duelo|falleci\p{L}*|acoso|lloró|llorar|llanto)(?![\p{L}])/iu;
/** Openers that make a question answerable with sí or no. */
const CLOSED_QUESTION =
  /^¿?\s*(te|le|les|fue|es|era|estuvo|está|estás|hiciste|pudiste|quieres|querías|tuviste|has|había|sabes|sabías|crees que|ya|hubo|lograste|terminaste)(?![\p{L}])/iu;
const LINKED_KINDS: ReadonlySet<BehindKind> = new Set(["aprendizaje", "mapa", "ascend", "valor"]);

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const nameRegExp = (name: string) =>
  new RegExp(`(?<![\\p{L}])${escapeRegExp(name)}(?![\\p{L}])`, "giu");

/** Other students' first names that appear in `text`. */
export function otherStudentsNamed(
  text: string,
  firstName: string,
  roster: readonly string[],
): string[] {
  const own = firstName.toLocaleLowerCase("es-PE");
  const seen = new Set<string>();
  for (const name of roster) {
    const n = name.trim();
    if (!n || n.toLocaleLowerCase("es-PE") === own) continue;
    if (nameRegExp(n).test(text)) seen.add(n);
  }
  return [...seen];
}

/** Replace every other student's name with "un compañero" (the suggested rewrite). */
export function withoutOtherNames(text: string, names: readonly string[]): string {
  return names.reduce((t, n) => t.replace(nameRegExp(n), "un compañero"), text);
}

/** Run the deterministic checks. An empty list means the window passes. */
export function runChecks(input: CheckInput): CheckFailure[] {
  const failures: CheckFailure[] = [];
  const moment = input.moment?.trim() ?? "";
  const question = input.question?.trim() ?? "";
  const hard = input.stageVariant === "dificil";

  const adjective = EMPTY_ADJECTIVES.exec(moment)?.[0];
  if (!moment || adjective) {
    failures.push({
      check: "hecho_concreto",
      message: adjective ? `Adjetivo sin hecho: «${adjective}».` : "Falta el momento.",
      suggestion: "¿Qué hizo exactamente, qué día y con qué? Treinta segundos más bastan.",
    });
  }

  if (!hard && !input.behind.some((b) => LINKED_KINDS.has(b.kind) && b.text.trim())) {
    failures.push({
      check: "aprendizaje_vinculado",
      message: "No enlaza un aprendizaje ni una meta.",
      suggestion: null,
    });
  }

  // Early Years carries a home task instead of a question (DESIGN_GUIDE §5).
  if (!question) {
    failures.push({ check: "pregunta_abierta", message: "Falta la pregunta.", suggestion: null });
  } else if (input.stageVariant !== "early_years" && !hard) {
    if (!question.includes("?") || CLOSED_QUESTION.test(question)) {
      failures.push({
        check: "pregunta_abierta",
        message: "Se puede responder con sí o no.",
        suggestion: "Empiece por qué, cómo, cuál o dónde.",
      });
    }
  }

  const texts = [moment, input.childWords ?? "", question, input.tutorLine ?? ""]
    .concat(input.behind.map((b) => b.text))
    .join("\n");
  const others = otherStudentsNamed(texts, input.firstName, input.rosterFirstNames);
  if (others.length > 0) {
    const inMoment = otherStudentsNamed(moment, input.firstName, input.rosterFirstNames);
    failures.push({
      check: "otro_estudiante",
      message: "Nombra a otro estudiante.",
      suggestion: inMoment.length > 0 ? withoutOtherNames(moment, inMoment).slice(0, 220) : null,
    });
  }

  if (!hard && SENSITIVE.test(texts)) {
    failures.push({
      check: "tema_sensible",
      message: "Toca un tema sensible.",
      suggestion: "Márquela como semana difícil y escríbala usted.",
    });
  }
  return failures;
}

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
