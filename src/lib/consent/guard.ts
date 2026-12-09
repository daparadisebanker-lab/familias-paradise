import "server-only";

import { redirect } from "next/navigation";

import { requireGuardian, type GuardianActor } from "@/lib/auth/guards";
import { requestClock } from "@/lib/request-clock";

import { hasCompletedConsent } from "./service";

/** Where the first-access consent step lives. */
export const CONSENT_STEP_PATH = "/cuenta/autorizaciones";

/**
 * requireGuardian() plus the first-access consent step (E1-07): a guardian who has not
 * answered every text in force (or has withdrawn the data consent) is sent to the step
 * before any window is shown. Revocation takes effect on the next request.
 *
 * Seam for the family area: in src/app/(familia)/layout.tsx (and in any family page or
 * action that reads windows) replace `requireGuardian()` with `requireConsentedGuardian()`.
 */
export async function requireConsentedGuardian(): Promise<GuardianActor> {
  const actor = await requireGuardian();
  if (!(await hasCompletedConsent(actor, (await requestClock()).now()))) {
    redirect(CONSENT_STEP_PATH);
  }
  return actor;
}
