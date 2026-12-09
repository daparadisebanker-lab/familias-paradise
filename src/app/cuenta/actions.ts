"use server";

import { redirect } from "next/navigation";

import { clearSessionCookie } from "@/lib/auth/cookies";
import { getActor } from "@/lib/auth/guards";
import { revokeSession } from "@/lib/auth/sessions";
import { requestClock } from "@/lib/request-clock";

export async function signOut(): Promise<void> {
  const actor = await getActor();
  if (actor.kind !== "anonymous" && actor.sessionId)
    await revokeSession(actor.sessionId, await requestClock());
  await clearSessionCookie();
  redirect("/entrar");
}
