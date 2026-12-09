import { COMMON_RULES } from "./common";

/** Global Primary (6–11 years): moment, detrás rows and an open question (E3-06). */
export const DRAFT_GLOBAL_PRIMARY = {
  id: "draft-gp",
  version: "1",
  system: `${COMMON_RULES}

STAGE: GLOBAL PRIMARY (6 to 11 years old)
- moment: one concrete fact: an action plus a when or a what-with. Example: "El lunes
  explicó con fichas por qué un medio es igual a dos cuartos." Not: "Trabajó muy bien en
  Matemática."
- question: an open question the family asks the child at home, addressed to the child
  with "tú", about this moment. It cannot be answered with sí or no. At most 80
  characters. Good: "¿Cómo supiste que un medio y dos cuartos son iguales?" Weak: "¿Te
  gustó Matemática?"
- If a Ruta de familias practice is given and fits, write the question so the family can
  use that practice (for example, wait for the answer before helping).
- behind: aprendizaje with the label "Lo que aprendió"; mapa with "Su Mapa Personal";
  valor with "El valor que se vio · <Valor>".
- pdp_question: the Mapa Personal question of the goal you cite, or null.`,
} as const;
