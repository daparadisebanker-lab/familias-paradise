/**
 * Capture error codes and the Spanish sentence each one shows (DESIGN_GUIDE §6: "usted",
 * no exclamation marks, say what happened and what to do). Shared with the client, which
 * receives only the code. Permanent errors stop the queue retrying that item.
 */
export const CAPTURE_ERRORS = {
  // Who and what
  not_signed_in: { permanent: true, copy: "Su sesión terminó. Vuelva a entrar para enviarlo." },
  not_staff: { permanent: true, copy: "Esta cuenta no puede grabar momentos." },
  student_not_in_section: {
    permanent: true,
    copy: "Este estudiante no está en sus secciones. No se guardó.",
  },
  capture_student_inactive: {
    permanent: true,
    copy: "Este estudiante ya no figura como activo. No se guardó.",
  },
  staff_mismatch: {
    permanent: true,
    copy: "Esta grabación se hizo con otra cuenta. Entre con esa cuenta para enviarla.",
  },
  input_invalid: { permanent: true, copy: "La grabación llegó incompleta. Grábela de nuevo." },
  // When
  no_open_week: {
    permanent: true,
    copy: "No hay una semana de captura abierta para esa fecha. No se guardó.",
  },
  capture_closed: {
    permanent: true,
    copy: "La captura de esa semana cerró el viernes a las 3:00 p. m. No se guardó.",
  },
  capture_holiday_week: { permanent: true, copy: "Esa semana no hay ventanas. No se guardó." },
  recorded_at_invalid: {
    permanent: true,
    copy: "La fecha del teléfono no coincide con la del colegio. Revísela y grabe de nuevo.",
  },
  // Consent and the photo rule
  "consent_required: imagen": {
    permanent: true,
    copy: "Su familia no autorizó fotos. Se puede guardar solo la voz.",
  },
  "consent_required: voz": {
    permanent: true,
    copy: "Su familia no autorizó grabar su voz. Se puede guardar el momento sin sus palabras.",
  },
  capture_early_years_only: {
    permanent: true,
    copy: "Sus palabras y su dibujo son solo para Early Years.",
  },
  // Media
  audio_empty: { permanent: true, copy: "La grabación quedó vacía. Grábela de nuevo." },
  audio_too_short: { permanent: true, copy: "La grabación es muy corta. Grábela de nuevo." },
  audio_too_long: { permanent: true, copy: "La grabación pasa de treinta segundos." },
  audio_too_large: { permanent: true, copy: "La grabación es demasiado pesada." },
  audio_type_invalid: {
    permanent: true,
    copy: "El teléfono grabó en un formato que no reconocemos.",
  },
  audio_type_mismatch: {
    permanent: true,
    copy: "El teléfono grabó en un formato que no reconocemos.",
  },
  audio_duration_mismatch: {
    permanent: true,
    copy: "La grabación no coincide con su duración. Grábela de nuevo.",
  },
  image_empty: { permanent: true, copy: "La foto llegó vacía. Tómela de nuevo." },
  image_too_large: { permanent: true, copy: "La foto es demasiado pesada." },
  image_type_invalid: { permanent: true, copy: "No pudimos leer la foto. Tómela de nuevo." },
  // Demo only
  dictation_disabled: { permanent: true, copy: "El dictado escrito solo existe en la demo." },
  // Transient
  upload_failed: {
    permanent: false,
    copy: "No se pudo enviar. Lo intentaremos de nuevo solo.",
  },
} as const satisfies Record<string, { permanent: boolean; copy: string }>;

export type CaptureErrorCode = keyof typeof CAPTURE_ERRORS;

export function isCaptureErrorCode(code: string): code is CaptureErrorCode {
  return Object.hasOwn(CAPTURE_ERRORS, code);
}

export function captureErrorCopy(code: string): string {
  return isCaptureErrorCode(code) ? CAPTURE_ERRORS[code].copy : CAPTURE_ERRORS.upload_failed.copy;
}

export function isPermanent(code: string): boolean {
  return isCaptureErrorCode(code) ? CAPTURE_ERRORS[code].permanent : false;
}

export class CaptureError extends Error {
  constructor(readonly code: CaptureErrorCode) {
    // "code: detail" so errorCode() in src/lib/log.ts extracts it without the text.
    super(`${code}: capture refused`);
    this.name = "CaptureError";
  }
}

/** Map a database refusal raised by a trigger to a capture code, or null if unknown. */
export function codeFromDatabase(error: unknown): CaptureErrorCode | null {
  const message = error instanceof Error ? error.message : "";
  for (const code of [
    "consent_required: imagen",
    "consent_required: voz",
    "capture_early_years_only",
    "capture_holiday_week",
    "capture_student_inactive",
  ] as const) {
    if (message.includes(code)) return code;
  }
  if (/row-level security|permission denied/.test(message)) return "student_not_in_section";
  return null;
}
