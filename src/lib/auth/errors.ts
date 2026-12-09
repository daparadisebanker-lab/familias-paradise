/** Auth failures carry a code; screens map codes to copy in the product voice. */
export type AuthErrorCode =
  | "code_invalid"
  | "code_expired"
  | "code_used"
  | "code_locked"
  | "rate_limited"
  | "link_invalid"
  | "link_expired"
  | "link_used"
  | "not_verified"
  | "session_invalid";

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(`${code}: authentication refused`);
    this.name = "AuthError";
  }
}

/** Copy for each failure (es-PE, usted, no exclamation marks). */
export const AUTH_ERROR_COPY: Record<AuthErrorCode, string> = {
  code_invalid: "El código no coincide. Revíselo e inténtelo otra vez.",
  code_expired: "El código venció. Pida uno nuevo.",
  code_used: "Ese código ya se usó. Pida uno nuevo.",
  code_locked: "Demasiados intentos con este código. Pida uno nuevo.",
  rate_limited: "Ya le enviamos varios códigos. Espere unos minutos antes de pedir otro.",
  link_invalid: "Este enlace no es válido. Pida un código para entrar.",
  link_expired: "Este enlace venció. Pida un código para entrar.",
  link_used: "Este enlace ya se usó. Pida un código para entrar.",
  not_verified:
    "La oficina aún no confirma su vínculo con el estudiante. Le avisaremos cuando esté listo.",
  session_invalid: "Su sesión terminó. Vuelva a entrar.",
};
