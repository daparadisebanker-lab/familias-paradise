import type { Stage } from "@/lib/domain/enums";

/**
 * Question bank (E3-09) — PLACEHOLDER CONTENT.
 *
 * Every entry below is fictional and was written by the engineering team as an example of
 * the format. Teachers replace it with their own questions (BACKLOG E3-09 is a content
 * item). The bank is used two ways: as style examples in the model's prompt, and as the
 * fallback question of the fixture drafter when no question can be built from the moment.
 *
 * Rules every entry must keep (DESIGN_GUIDE §6): open (not answerable with sí/no), only the
 * child can answer it, up to 80 characters. Early Years entries are a home task addressed
 * to the family, not a question. tests/drafting/question-bank.test.ts checks all of this.
 */
export const QUESTION_BANK_IS_PLACEHOLDER = true;

export interface BankEntry {
  stage: Stage;
  /** Area as in syllabus_units.area, or "*" for any area. */
  area: string;
  text: string;
}

export const QUESTION_BANK: readonly BankEntry[] = [
  // Early Years: a home task for the family.
  {
    stage: "early_years",
    area: "Ciencia",
    text: "Déjele regar una planta de la casa esta semana.",
  },
  {
    stage: "early_years",
    area: "Comunicación",
    text: "Pídale que le cuente lo que hizo, sin preguntarle nada.",
  },
  {
    stage: "early_years",
    area: "Matemática",
    text: "Cuenten juntos las cucharas al poner la mesa.",
  },
  {
    stage: "early_years",
    area: "Personal Social",
    text: "Déjele ayudar a guardar las compras, una bolsa suya.",
  },
  { stage: "early_years", area: "*", text: "Pídale que le muestre cómo lo hizo, sin ayudarle." },

  // Global Primary.
  { stage: "global_primary", area: "Ciencia y Tecnología", text: "¿Qué descubriste al medir?" },
  {
    stage: "global_primary",
    area: "Ciencia y Tecnología",
    text: "¿Qué harías distinto si lo midieras otra vez?",
  },
  {
    stage: "global_primary",
    area: "Matemática",
    text: "¿Cómo lo explicarías con algo de la cocina?",
  },
  {
    stage: "global_primary",
    area: "Matemática",
    text: "¿Cómo supiste que tu respuesta estaba bien?",
  },
  { stage: "global_primary", area: "Comunicación", text: "¿Qué parte cambiaste y por qué?" },
  { stage: "global_primary", area: "Personal Social", text: "¿Qué propondrías para la casa?" },
  {
    stage: "global_primary",
    area: "*",
    text: "¿Qué fue lo que más te costó y cómo lo resolviste?",
  },

  // Global Secondary.
  {
    stage: "global_secondary",
    area: "Desarrollo Personal · Paradise Ascend",
    text: "¿Qué te sorprendió de esa profesión?",
  },
  {
    stage: "global_secondary",
    area: "Matemática",
    text: "¿Dónde viste una relación así fuera del aula?",
  },
  {
    stage: "global_secondary",
    area: "Comunicación",
    text: "¿Qué pregunta te dio la mejor respuesta?",
  },
  {
    stage: "global_secondary",
    area: "Ciencia y Tecnología",
    text: "¿Qué cambiarías en casa con lo que mediste?",
  },
  { stage: "global_secondary", area: "*", text: "¿Qué decidiste tú y qué decidió el grupo?" },
];

/** Entries for a stage, the area's first, then the general ones. */
export function bankFor(stage: Stage, area?: string | null): BankEntry[] {
  const own = QUESTION_BANK.filter((e) => e.stage === stage);
  return [
    ...own.filter((e) => area && e.area === area),
    ...own.filter((e) => e.area === "*"),
    ...own.filter((e) => e.area !== "*" && e.area !== area),
  ];
}
