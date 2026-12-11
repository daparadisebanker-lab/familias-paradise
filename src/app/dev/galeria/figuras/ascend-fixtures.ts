/**
 * Fictional Paradise Ascend paths for the figure gallery: the three hand-written scenarios of
 * the seed (src/seed/ascend.ts) and a 1.º student at the start of the path, shaped exactly as
 * the screens shape the database rows. Nothing here is real.
 */
import { shapeAscendPath, type AscendPath, type AscendRecord } from "@/lib/ascend/path";
import { ASCEND_STEPS } from "@/lib/ascend/steps";
import { ASCEND_STORIES } from "@/seed/ascend";

function story(key: string): AscendRecord[] {
  return (ASCEND_STORIES[key] ?? []).map((r, i) => ({
    id: `${key}-${String(i).padStart(2, "0")}`,
    step: r.step,
    kind: r.kind,
    route: r.route ?? null,
    note: r.note,
    on: r.on,
    byStudent: r.kind === "decision" || r.kind === "pregunta",
  }));
}

export const ASCEND_GALLERY: { key: string; name: string; title: string; path: AscendPath }[] = [
  {
    key: "fuera",
    name: "Naomi",
    title: "5.º · decide estudiar fuera del Perú",
    path: shapeAscendPath(ASCEND_STEPS, story("5b_naomi"), 5),
  },
  {
    key: "peru",
    name: "Noelia",
    title: "4.º · decide estudiar en el Perú",
    path: shapeAscendPath(ASCEND_STEPS, story("4a_noelia"), 4),
  },
  {
    key: "abierto",
    name: "Mateo",
    title: "3.º · todavía no decide",
    path: shapeAscendPath(ASCEND_STEPS, story("mateo"), 3),
  },
  {
    key: "inicio",
    name: "Lucía",
    title: "1.º · al empezar, sin registros",
    path: shapeAscendPath(ASCEND_STEPS, [], 1),
  },
];
