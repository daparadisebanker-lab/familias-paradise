import type { Step } from "@/components/viz";
import type { Progress } from "@/lib/student/submissions";

/**
 * Where this week's window is, in one short sentence, for the places that only point to it
 * (Mi hilo). The full explanation stays on /estudiante.
 */
export const PROGRESS_SHORT: Record<Progress, string> = {
  sin_empezar: "Todavía no escribe su momento.",
  borrador: "Tiene un borrador sin enviar.",
  con_tutor: "Lo tiene su tutoría.",
  aprobada: "Está aprobado.",
  entregada: "Ya está en casa.",
  no_compartida: "Decidió no compartir esta semana.",
  retirada: "Retiró su texto.",
  no_enviada: "Esta semana no se envió.",
};

/** The four steps of a week's window, as the foundation's `Steps` draws a path of states. */
const STEPS: { key: string; label: string }[] = [
  { key: "escrito", label: "Escrito" },
  { key: "tutoria", label: "Con tutoría" },
  { key: "aprobado", label: "Aprobado" },
  { key: "entregado", label: "En casa" },
];

/** Index of the step the window is at (0 while it is being written). */
export function stepIndex(progress: Progress): number {
  switch (progress) {
    case "con_tutor":
      return 1;
    case "aprobada":
      return 2;
    case "entregada":
      return 3;
    default:
      return 0;
  }
}

/** The week's path: steps before the current one done, the current one now, the rest to come. */
export function weekSteps(progress: Progress): Step[] {
  const at = stepIndex(progress);
  return STEPS.map((s, i) => ({
    ...s,
    state: i < at ? "hecho" : i === at ? "actual" : "pendiente",
  }));
}
