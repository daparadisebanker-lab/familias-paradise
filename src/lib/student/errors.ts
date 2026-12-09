/**
 * Database refusals that a student, tutor or teacher can meet in this area, mapped to copy
 * in the product voice (es-PE, usted). Anything else is a generic failure; the code is
 * logged, never the message (it could carry content).
 */
const COPY: [RegExp, string][] = [
  [
    /submission_locked|window_content_locked/,
    "Su ventana ya llegó a su familia. Ya no se puede cambiar.",
  ],
  [/submission_window_closed/, "La ventana de esta semana ya no se enviará. Hable con su tutor."],
  [/submission_already_sent/, "Ya envió su texto a su tutor. Si no quiere compartirlo, retírelo."],
  [/submission_incomplete/, "Escriba su momento antes de enviarlo."],
  [/submission_wrong_stage/, "Esta página es para estudiantes de Global Secondary."],
  [/submission_holiday_week/, "Esta semana no hay ventana. Vuelva la próxima."],
  [/submission_day_outside_week/, "Elija un día de esta semana."],
  [/writing_closed/, "La escritura de esta semana cerró el viernes a las 3:00 p. m."],
  [/mapa_progress_staff_only/, "El avance de una meta lo registra su tutor."],
  [/talk_request_open/, "Su tutor ya sabe que quiere hablar. Le buscará pronto."],
  [/child_words_wrong_stage/, "Sus palabras se registran así solo en Global Primary."],
  [/child_words_window_not_editable/, "Esta ventana ya no se puede cambiar."],
];

export const GENERIC_ERROR = "No pudimos guardar. Intente de nuevo en unos minutos.";

export function copyForError(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error);
  for (const [pattern, copy] of COPY) if (pattern.test(message)) return copy;
  return null;
}

export class StudentError extends Error {
  constructor(code: string) {
    super(`${code}: refused`);
    this.name = "StudentError";
  }
}
