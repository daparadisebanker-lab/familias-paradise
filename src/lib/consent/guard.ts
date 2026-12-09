import "server-only";

import { redirect } from "next/navigation";

import { getActor, requireGuardian, type GuardianActor } from "@/lib/auth/guards";
import { requestClock } from "@/lib/request-clock";

import { hasCompletedConsent } from "./service";

/** Where the first-access consent step lives. */
export const CONSENT_STEP_PATH = "/cuenta/autorizaciones";

/**
 * requireGuardian() plus the first-access consent step (E1-07): a guardian who has not
 * answered every text in force (or has withdrawn the data consent) is sent to the step
 * before any window is shown. Revocation takes effect on the next request.
 *
 * Used by the family area's layout, every family page and every family server action. The
 * step itself lives under /cuenta, outside the gate, so there is no redirect loop; after
 * the step (`desde=acceso`) the guardian lands on Inicio.
 */
export async function requireConsentedGuardian(): Promise<GuardianActor> {
  const actor = await requireGuardian();
  if (!(await hasCompletedConsent(actor, (await requestClock()).now()))) {
    redirect(`${CONSENT_STEP_PATH}?desde=acceso`);
  }
  return actor;
}

/**
 * The same gate for route handlers (media, reply upload), which answer instead of
 * redirecting: null unless a guardian is signed in and has completed the consent step.
 */
export async function consentedGuardianOrNull(): Promise<GuardianActor | null> {
  const actor = await getActor();
  if (actor.kind !== "guardian") return null;
  return (await hasCompletedConsent(actor, (await requestClock()).now())) ? actor : null;
}
