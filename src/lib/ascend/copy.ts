import { numberWord } from "@/lib/format";
import { countNoun } from "@/lib/viz";

import { ASCEND_ROUTE_IN, ASCEND_ROUTE_LABEL, ASCEND_ROUTES, type AscendStep } from "./model";
import type { AscendPath } from "./path";

/**
 * Shared words of the Ascend screens: the figure's caption, the form options and the one-line
 * summary used where the path is only linked. Whole numbers, no scores, routes never ranked.
 */

const two = (n: number) => String(n).padStart(2, "0");

export function ascendCaption(
  path: AscendPath,
  audience: "estudiante" | "familia" | "docente",
  name: string,
): string {
  const whose = audience === "estudiante" ? "su camino" : `el camino de ${name}`;
  const decision = audience === "estudiante" ? "una decisión suya" : `una decisión de ${name}`;
  return [
    `Los ${numberWord(path.columns.length)} pasos de Paradise Ascend, de 1.º a 5.º de secundaria.`,
    `Cada marca es algo registrado en ${whose}: una conversación en tutoría, una exploración, una evidencia, ${decision} o una pregunta abierta.`,
    path.fork >= 0 ? "Desde «Compara», las tres rutas van lado a lado y valen igual." : null,
    `${countNoun(path.total, "registro", "registros")} hasta hoy.`,
    "No es una calificación.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function stepOptions(steps: readonly AscendStep[]) {
  return steps.map((s) => ({ value: s.key, label: `${two(s.position)} · ${s.title}` }));
}

export function routeOptions() {
  return ASCEND_ROUTES.map((r) => ({ value: r, label: ASCEND_ROUTE_LABEL[r] }));
}

/**
 * One sentence on where the student is, for a link to the path: the decision when there is
 * one, otherwise that exploring is the normal state. Never a level or a percentage.
 */
export function ascendSummary(
  path: AscendPath,
  audience: "estudiante" | "familia" | "docente",
  name: string,
): string {
  const who = audience === "estudiante" ? "Usted" : name;
  const plans = path.routes.filter((r) => r.decisions.length > 0).map((r) => r.route);
  if (plans.length === 1)
    return `${who} ha anotado una decisión: estudiar ${ASCEND_ROUTE_IN[plans[0]!]}.`;
  if (plans.length > 1) {
    const places = plans.map((r) => ASCEND_ROUTE_IN[r]);
    const list = `${places.slice(0, -1).join(", ")} y ${places.at(-1)}`;
    return `${who} ha anotado decisiones sobre ${numberWord(plans.length)} rutas: ${list}.`;
  }
  if (path.total === 0)
    return audience === "estudiante"
      ? "Su camino empieza en tutoría, conociéndose."
      : `El camino de ${name} empieza en tutoría, conociéndose.`;
  return audience === "estudiante"
    ? "Todavía explora, y es lo normal: la ruta empieza explorando, no eligiendo."
    : `${name} todavía explora, y es lo normal: la ruta empieza explorando, no eligiendo.`;
}

/** The short line of a student in the tutor's section list: a decision or «todavía explora». */
export function ascendListLine(path: AscendPath): string {
  const plans = path.routes
    .filter((r) => r.decisions.length > 0)
    .map((r) => ASCEND_ROUTE_IN[r.route]);
  if (plans.length === 0) return path.total === 0 ? "Sin registros todavía." : "Todavía explora.";
  const list = plans.length === 1 ? plans[0] : `${plans.slice(0, -1).join(", ")} y ${plans.at(-1)}`;
  return `${plans.length === 1 ? "Decisión anotada" : "Decisiones anotadas"}: ${list}.`;
}
