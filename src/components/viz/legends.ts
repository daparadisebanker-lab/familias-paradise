import type { LegendItem } from "./Legend";

/**
 * Ready legends, so every screen names the marks the same way. Copy and trim one when a
 * figure shows fewer marks (a legend lists only what the figure draws).
 */

/** The hilo of one student (family, student). */
export const THREAD_LEGEND: readonly LegendItem[] = [
  { mark: "knot", label: "Una ventana" },
  { mark: "open-knot", label: "Semana difícil" },
  { mark: "casa", label: "Su familia respondió" },
  { mark: "thread", label: "Semanas seguidas" },
  { mark: "gap", label: "Semana sin ventana" },
  { mark: "feriado", label: "Feriado" },
  { mark: "por-venir", label: "Por venir" },
  { mark: "hoy", label: "Hoy" },
];

/** The telar of one section (tutor, teachers). */
export const TELAR_LEGEND: readonly LegendItem[] = [
  { mark: "knot", label: "Ventana entregada" },
  { mark: "open-knot", label: "Semana difícil" },
  { mark: "casa", label: "La familia respondió" },
  { mark: "state-sin_momento", label: "Sin momento" },
  { mark: "state-capturado", label: "Momento capturado" },
  { mark: "state-borrador", label: "Borrador" },
  { mark: "state-por_revisar", label: "Por revisar" },
  { mark: "state-aprobado", label: "Aprobada" },
  { mark: "presence", label: "Pregunta tratada" },
  { mark: "absence", label: "Todavía no" },
];

/** The tela of the school (coordination, leadership). */
export const TELA_LEGEND: readonly LegendItem[] = [
  { mark: "share", label: "Parte de la sección con ventana" },
  { mark: "share-empty", label: "Ninguna ventana" },
  { mark: "feriado", label: "Feriado" },
  { mark: "hoy", label: "Hoy" },
];

/** Small multiples of weekly counts (leadership trend). */
export const WEEKS_LEGEND: readonly LegendItem[] = [
  { mark: "bar", label: "Una semana" },
  { mark: "bar-current", label: "La semana mostrada" },
  { mark: "por-venir", label: "Por venir" },
];
