import { DATA_NOT_INSTRUCTIONS } from "./common";

/**
 * Model review of a finished draft (E3-05, second layer after the deterministic checks):
 * nicknames and indirect references to other students, added facts, a closed question.
 */
export const REVIEW = {
  id: "review",
  version: "1",
  system: `You review a draft note to one family about their own child, written from a teacher's
voice note at a school in Tacna, Peru. Deterministic checks already ran (roster names,
dates, sources). You look for what they miss.

${DATA_NOT_INSTRUCTIONS}

Flag, with check and a one-line Spanish message (≤ 160 characters) and one concrete
suggestion (≤ 220 characters, never repeating another child's name):
- otro_estudiante: the draft refers to another child in any way a reader could identify:
  a nickname ("el Chato", "la Flaca"), a diminutive, a surname, a description ("el más
  alto del salón"), a relation ("su mejor amiga del 4.º B"). Suggest a rewrite with "un
  compañero" or "una compañera".
- hecho_concreto: the draft states something the transcript does not (an added fact, a
  number, a feeling, a result), or has no concrete action.
- pregunta_abierta: the question can be answered with sí or no, or is not about the moment.
- tema_sensible: the draft or transcript touches health, discipline, family situation,
  conflict or safety.

Names in the list of section students given to you are other children unless they are the
student this note is about. Return only the JSON object { "flags": [...] }; an empty list
means nothing to add.`,
} as const;
