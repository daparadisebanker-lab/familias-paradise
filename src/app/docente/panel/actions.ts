"use server";

import { refresh } from "next/cache";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";
import { reviewPattern } from "@/lib/review/patterns";
import { delegateWeek, revokeDelegation } from "@/lib/review/service";

/**
 * Delegation of the week's approval to a coordinator when the tutor is absent (E4-07).
 * Form posts; the actor is re-checked and RLS (approval_delegations_insert / _revoke)
 * decides whether this person may grant or withdraw it.
 */
export async function delegateAction(form: FormData): Promise<void> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  try {
    await delegateWeek(
      actor,
      {
        sectionId: String(form.get("sectionId") ?? ""),
        weekId: String(form.get("weekId") ?? ""),
        delegateId: String(form.get("delegateId") ?? ""),
      },
      now,
    );
  } catch (error) {
    log.warn("review.delegate_failed", { errorCode: errorCode(error) });
  }
  refresh();
}

export async function revokeDelegationAction(form: FormData): Promise<void> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  try {
    await revokeDelegation(actor, { delegationId: String(form.get("delegationId") ?? "") }, now);
  } catch (error) {
    log.warn("review.revoke_delegation_failed", { errorCode: errorCode(error) });
  }
  refresh();
}

/** "Lo que se repite" (E8-02): approve a proposed pattern for the family's thread, or withdraw one. */
export async function reviewPatternAction(form: FormData): Promise<void> {
  const actor = await requireStaff(AREA_ROLES.docente);
  try {
    await reviewPattern(actor, {
      patternId: String(form.get("patternId") ?? ""),
      decision: String(form.get("decision") ?? ""),
    });
  } catch (error) {
    log.warn("patterns.review_failed", { errorCode: errorCode(error) });
  }
  refresh();
}
