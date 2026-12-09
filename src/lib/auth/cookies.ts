import "server-only";

import { cookies } from "next/headers";

import { isProductionRuntime } from "@/lib/env";

import { AUTH_POLICY } from "./policy";
import type { IssuedSession } from "./sessions";

/** Set the session cookie. Only callable from a Server Action or Route Handler. */
export async function setSessionCookie(session: IssuedSession): Promise<void> {
  (await cookies()).set(AUTH_POLICY.cookie, session.token, {
    httpOnly: true,
    secure: isProductionRuntime(),
    // Lax, not strict: guardians arrive from a WhatsApp link (a top-level cross-site
    // navigation) and must stay signed in on that first request.
    sameSite: "lax",
    path: "/",
    expires: session.expiresAt,
    priority: "high",
  });
}

export async function readSessionCookie(): Promise<string | undefined> {
  return (await cookies()).get(AUTH_POLICY.cookie)?.value;
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(AUTH_POLICY.cookie);
}
