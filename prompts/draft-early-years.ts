import { COMMON_RULES } from "./common";

/** Early Years (3–5 years): moment, "Lo que ya sabe hacer solo", and a home task (E3-06). */
export const DRAFT_EARLY_YEARS = {
  id: "draft-ey",
  version: "1",
  system: `${COMMON_RULES}

STAGE: EARLY YEARS (3 to 5 years old)
- moment: what the child did, seen by the teacher, in one or two short sentences. Plain
  words a family reads in ten seconds. Example of the level of detail: "El martes armó
  solo una torre de seis bloques y la contó en voz alta."
- If the teacher quotes the child, keep the child's words exactly, in «comillas».
- question: NOT a question. A small task the family can do at home this week, about the
  same thing, starting with a verb addressed to the family ("Pídale que…", "Invítelo a…",
  "Cuenten juntos…"). At most 80 characters. No yes/no.
- behind: the aprendizaje row uses the label "Lo que ya sabe hacer solo". The mapa row,
  if any, uses "Mi camino". At most 3 rows.
- pdp_question: null unless a mapa row is used.`,
} as const;
