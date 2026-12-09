"use server";

import { redirect } from "next/navigation";

import { setSessionCookie } from "@/lib/auth/cookies";
import { AuthError, type AuthErrorCode } from "@/lib/auth/errors";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";
import { signInWithClassCode } from "@/lib/student/class-codes";

export type ClassCodeState = { error?: string; value?: string };

/** Student copy: the code comes from the tutor, so a new one is asked for in class. */
const COPY: Partial<Record<AuthErrorCode, string>> = {
  code_invalid: "El código no coincide. Revíselo letra por letra.",
  code_expired: "El código venció. Pida otro a su tutoría.",
  code_used: "Ese código ya se usó. Pida otro a su tutoría.",
  code_locked: "Demasiados intentos. Espere unos minutos y pida otro código a su tutoría.",
  rate_limited: "Demasiados intentos. Espere unos minutos y pida otro código a su tutoría.",
};

/** E9-04: sign in with the one-time code the tutor shows in tutor time. */
export async function enterWithClassCode(
  _prev: ClassCodeState,
  form: FormData,
): Promise<ClassCodeState> {
  const raw = String(form.get("code") ?? "").slice(0, 32);
  try {
    const session = await signInWithClassCode(raw, await requestClock());
    await setSessionCookie(session);
  } catch (error) {
    if (error instanceof AuthError) {
      return { value: raw, error: COPY[error.code] ?? COPY.code_invalid };
    }
    log.error("auth.class_code.failed", { errorCode: errorCode(error) });
    return { value: raw, error: "No pudimos continuar. Intente de nuevo en unos minutos." };
  }
  redirect("/estudiante");
}
