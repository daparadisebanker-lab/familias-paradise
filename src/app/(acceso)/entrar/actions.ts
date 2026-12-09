"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { issueSignInCode, verifySignInCode } from "@/lib/auth/codes";
import { setSessionCookie } from "@/lib/auth/cookies";
import { AUTH_ERROR_COPY, AuthError } from "@/lib/auth/errors";
import { homeFor } from "@/lib/auth/guards";
import { createSession } from "@/lib/auth/sessions";
import { log, errorCode } from "@/lib/log";
import { getMessenger } from "@/lib/ports";
import { requestClock } from "@/lib/request-clock";

export type SignInState =
  | { step: "identify"; error?: string; value?: string }
  | { step: "code"; challengeId: string; hint: string; error?: string };

const GENERIC = "No pudimos continuar. Intente de nuevo en unos minutos.";

function copyFor(error: unknown): string {
  if (error instanceof AuthError) return AUTH_ERROR_COPY[error.code];
  log.error("auth.sign_in.failed", { errorCode: errorCode(error) });
  return GENERIC;
}

export async function requestCode(_prev: SignInState, form: FormData): Promise<SignInState> {
  const raw = String(form.get("identifier") ?? "");
  try {
    const { challengeId, destinationHint } = await issueSignInCode(raw, {
      clock: await requestClock(),
      messenger: getMessenger(),
    });
    return { step: "code", challengeId, hint: destinationHint };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { step: "identify", value: raw, error: error.issues[0]?.message ?? "Revise el dato." };
    }
    return { step: "identify", value: raw, error: copyFor(error) };
  }
}

export async function confirmCode(prev: SignInState, form: FormData): Promise<SignInState> {
  if (prev.step !== "code") return { step: "identify" };
  const clock = await requestClock();
  let home: string;
  try {
    const subject = await verifySignInCode(
      { challengeId: prev.challengeId, code: String(form.get("code") ?? "") },
      { clock },
    );
    const session = await createSession(subject, "code", clock);
    await setSessionCookie(session);
    home = homeFor(session.actor);
  } catch (error) {
    return { ...prev, error: copyFor(error) };
  }
  redirect(home);
}
