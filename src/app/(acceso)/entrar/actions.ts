"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { identifierSchema, issueSignInCode, verifySignInCode } from "@/lib/auth/codes";
import { setSessionCookie } from "@/lib/auth/cookies";
import { DOOR_COOKIE, DOOR_COOKIE_MAX_AGE, parseDoor } from "@/lib/auth/door";
import { AuthError, type AuthErrorCode } from "@/lib/auth/errors";
import { homeFor } from "@/lib/auth/guards";
import { createSession } from "@/lib/auth/sessions";
import { isProductionRuntime } from "@/lib/env";
import { errorCode, log } from "@/lib/log";
import { getMessenger } from "@/lib/ports";
import { requestClock } from "@/lib/request-clock";

/**
 * E1-04 / E1-05: sign in with a one-time code to the phone or e-mail on file. The answer to
 * "send me a code" is the same whether or not the address is registered (no enumeration);
 * rate limits live in src/lib/auth/codes.ts.
 */
export type SignInState =
  | { step: "identify"; value?: string; error?: string }
  | {
      step: "code";
      challengeId: string;
      hint: string;
      channel: "whatsapp" | "email";
      value: string;
      error?: string;
      /** The code can no longer be used: the only way on is a new code. */
      spent?: boolean;
      notice?: string;
    }
  | { step: "pending" };

const COPY: Partial<Record<AuthErrorCode, string>> = {
  code_invalid: "El código no coincide. Revíselo e inténtelo otra vez.",
  code_expired: "El código venció. Pida uno nuevo: llega en unos segundos.",
  code_used: "Ese código ya se usó. Pida uno nuevo.",
  code_locked: "Hubo demasiados intentos con este código. Pida uno nuevo.",
  rate_limited:
    "Ya le enviamos varios códigos. Espere quince minutos antes de pedir otro, o use el último que recibió.",
};
const SPENT: AuthErrorCode[] = ["code_expired", "code_used", "code_locked"];
const GENERIC = "No pudimos continuar. Intente de nuevo en unos minutos.";

function copyFor(error: unknown): string {
  if (error instanceof AuthError) return COPY[error.code] ?? GENERIC;
  log.error("auth.sign_in.failed", error, { errorCode: errorCode(error) });
  return GENERIC;
}

async function issue(raw: string) {
  const { challengeId, destinationHint } = await issueSignInCode(raw, {
    clock: await requestClock(),
    messenger: getMessenger(),
  });
  const channel = identifierSchema.parse(raw).channel;
  return { challengeId, hint: destinationHint, channel };
}

export async function requestCode(_prev: SignInState, form: FormData): Promise<SignInState> {
  const raw = String(form.get("identifier") ?? "").slice(0, 200);
  const door = parseDoor(form.get("puerta"));
  try {
    const issued = await issue(raw);
    // The door, not the person: set for any address, so it tells nothing about who exists.
    if (door)
      (await cookies()).set(DOOR_COOKIE, door, {
        httpOnly: true,
        secure: isProductionRuntime(),
        sameSite: "lax",
        path: "/entrar",
        maxAge: DOOR_COOKIE_MAX_AGE,
      });
    return { step: "code", value: raw, ...issued };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { step: "identify", value: raw, error: error.issues[0]?.message ?? "Revise el dato." };
    }
    return { step: "identify", value: raw, error: copyFor(error) };
  }
}

export async function resendCode(prev: SignInState): Promise<SignInState> {
  if (prev.step !== "code") return { step: "identify" };
  try {
    return {
      step: "code",
      value: prev.value,
      ...(await issue(prev.value)),
      notice: "Le enviamos un código nuevo. El anterior ya no sirve.",
    };
  } catch (error) {
    return { ...prev, error: copyFor(error), notice: undefined };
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
    // E1-06: the code was right, but the office has not confirmed the link to a child yet.
    if (error instanceof AuthError && error.code === "not_verified") return { step: "pending" };
    return {
      ...prev,
      notice: undefined,
      error: copyFor(error),
      spent: error instanceof AuthError && SPENT.includes(error.code),
    };
  }
  redirect(home);
}
