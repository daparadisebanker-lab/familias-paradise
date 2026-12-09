"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatTime } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";
import { formatClassCode, issueClassCode } from "@/lib/student/class-codes";
import { markTalkSeen } from "@/lib/student/talk";

/**
 * E9-04 (tutor side): issue a one-time class code, shown once on the tutor's screen and
 * never stored in clear. Also marks a student's talk request as attended. Both re-check
 * the staff actor; RLS limits them to students of sections the actor tutors.
 */
export type IssueState =
  | { status: "idle" }
  | { status: "issued"; studentId: string; name: string; code: string; until: string }
  | { status: "error"; error: string };

export async function issueCodeAction(_prev: IssueState, form: FormData): Promise<IssueState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const parsed = z.uuid().safeParse(form.get("studentId"));
  if (!parsed.success) return { status: "error", error: "Elija un estudiante." };
  try {
    const issued = await issueClassCode(actor, parsed.data, await requestClock());
    return {
      status: "issued",
      studentId: issued.studentId,
      name: issued.name,
      code: formatClassCode(issued.code),
      until: formatTime(issued.expiresAt),
    };
  } catch (error) {
    log.error("student_code.issue.failed", { errorCode: errorCode(error) });
    return { status: "error", error: "No pudimos crear el código. Intente de nuevo." };
  }
}

export type SeenState = { error?: string };

export async function markSeenAction(_prev: SeenState, form: FormData): Promise<SeenState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  try {
    const ok = await markTalkSeen(actor, { requestId: String(form.get("requestId") ?? "") }, now);
    if (!ok) return { error: "Ese pedido ya no está abierto." };
  } catch (error) {
    log.error("student_talk.seen.failed", { errorCode: errorCode(error) });
    return { error: "No pudimos guardar. Intente de nuevo." };
  }
  revalidatePath("/docente/estudiantes");
  return {};
}
