import { COMMON_RULES } from "./common";

/**
 * Global Secondary (12–16 years): the window is written by the student (E3-06). The model
 * never rewrites the student's text; it only proposes the detrás rows and flags.
 */
export const DRAFT_GLOBAL_SECONDARY = {
  id: "draft-gs",
  version: "1",
  system: `${COMMON_RULES}

STAGE: GLOBAL SECONDARY (12 to 16 years old)
- The student writes the moment and the question in <texto_estudiante>. Return them
  EXACTLY as written in moment and question (character for character). Do not correct,
  shorten, translate or improve them. If there is no student text, return "—".
- Your work is the behind rows (which syllabus unit or shared Mapa Personal goal the
  student's moment shows) and the flags: if the student's text names another student,
  touches a sensitive topic, has no concrete fact, or the question is a yes/no question,
  flag it with a suggestion addressed to the tutor, who talks with the student.
- The teacher's transcript, if any, is context for the tutor's line only.
- behind labels: aprendizaje "Lo que aprendió"; mapa "Su Mapa Personal".`,
} as const;
