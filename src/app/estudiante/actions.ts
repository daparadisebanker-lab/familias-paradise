"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { requireStudent } from "@/lib/auth/guards";
import { processStudentWindow } from "@/lib/drafting/pipeline";
import { formatTime } from "@/lib/format";
import { log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";
import { copyForError, GENERIC_ERROR } from "@/lib/student/errors";
import { setGoalShared } from "@/lib/student/goals";
import {
  declineThisWeek,
  requestTalk,
  saveDraft,
  sendToTutor,
  undoDecline,
  withdraw,
  type DraftInput,
} from "@/lib/student/submissions";

/**
 * Student server actions (E9-01, E9-03). Each one re-reads the signed-in actor: the form
 * never says who the student is. The database (RLS and the submission trigger) decides
 * what is allowed; these only translate refusals into copy. Logs carry codes, never text.
 */
export type FormState = { error?: string };

function refusal(error: unknown, event: string): string {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    if (issue?.code === "too_small") return "Escriba su momento antes de enviarlo.";
    return issue?.message ?? "Revise el texto.";
  }
  const copy = copyForError(error);
  if (copy) return copy;
  log.error(event, error);
  return GENERIC_ERROR;
}

function fields(form: FormData): DraftInput {
  return {
    moment: String(form.get("moment") ?? "").trim(),
    question: String(form.get("question") ?? "").trim(),
    observedOn: String(form.get("observedOn") ?? ""),
  };
}

export type AutosaveResult = { savedAt: string } | { error: string };

/** Autosave from the writing surface (debounced on the client). */
export async function autosaveAction(values: DraftInput): Promise<AutosaveResult> {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  try {
    const { savedAt } = await saveDraft(actor, now, values);
    return { savedAt: formatTime(savedAt) };
  } catch (error) {
    return { error: refusal(error, "student.autosave.failed") };
  }
}

export async function sendAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  try {
    const v = fields(form);
    const { windowId } = await sendToTutor(actor, now, { ...v, moment: v.moment ?? "" });
    if (windowId) {
      // Drafting checks the student's text (never rewrites it); the sweep is the backstop.
      after(async () => {
        try {
          await processStudentWindow(windowId, { trigger: "student" });
        } catch (error) {
          log.error("student.check_after.failed", error, { windowId });
        }
      });
    }
  } catch (error) {
    return { error: refusal(error, "student.send.failed") };
  }
  revalidatePath("/estudiante");
  redirect("/estudiante");
}

export async function declineAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  const choice = form.get("tutorLine");
  if (choice !== "si" && choice !== "no") return { error: "Elija una de las dos opciones." };
  try {
    await declineThisWeek(actor, now, { tutorMaySendLine: choice === "si" });
  } catch (error) {
    return { error: refusal(error, "student.decline.failed") };
  }
  revalidatePath("/estudiante");
  redirect("/estudiante");
}

export async function undoDeclineAction(): Promise<FormState> {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  try {
    await undoDecline(actor, now);
  } catch (error) {
    return { error: refusal(error, "student.undo_decline.failed") };
  }
  revalidatePath("/estudiante");
  redirect("/estudiante");
}

export async function withdrawAction(): Promise<FormState> {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  try {
    await withdraw(actor, now);
  } catch (error) {
    return { error: refusal(error, "student.withdraw.failed") };
  }
  revalidatePath("/estudiante");
  redirect("/estudiante");
}

export async function requestTalkAction(): Promise<FormState> {
  const actor = await requireStudent();
  try {
    await requestTalk(actor);
  } catch (error) {
    return { error: refusal(error, "student.talk.failed") };
  }
  revalidatePath("/estudiante/hablar");
  return {};
}

export async function shareGoalAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStudent();
  try {
    const ok = await setGoalShared(actor, {
      goalId: String(form.get("goalId") ?? ""),
      shared: form.get("shared") === "si",
    });
    if (!ok) return { error: "No encontramos esa meta." };
  } catch (error) {
    return { error: refusal(error, "student.goal_share.failed") };
  }
  revalidatePath("/estudiante/mapa");
  return {};
}
