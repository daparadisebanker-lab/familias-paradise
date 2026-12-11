"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { AscendFormState } from "@/components/ascend/AscendNoteForm";
import { ascendErrorCopy, noteForMyself } from "@/lib/ascend/write";
import { requireStudent } from "@/lib/auth/guards";
import { log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";
import { GENERIC_ERROR } from "@/lib/student/errors";

/**
 * The student notes a decision or an open question on their own Paradise Ascend path. The
 * form never says who the student is: the action re-reads the actor, and the database
 * (RLS and the guard) decides. Logs carry the code, never the sentence.
 */
export async function noteAscendAction(
  prev: AscendFormState,
  form: FormData,
): Promise<AscendFormState> {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  try {
    await noteForMyself(actor, now, {
      step: String(form.get("step") ?? "") as never,
      kind: String(form.get("kind") ?? "") as never,
      route: String(form.get("route") ?? "") as never,
      note: String(form.get("note") ?? ""),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      return { error: issue?.path[0] === "note" ? issue.message : "Elija qué es y en qué paso." };
    }
    const copy = ascendErrorCopy(error);
    if (copy) return { error: copy };
    log.error("student.ascend_note.failed", error);
    return { error: GENERIC_ERROR };
  }
  revalidatePath("/estudiante/ascend");
  return { ok: (prev.ok ?? 0) + 1 };
}
