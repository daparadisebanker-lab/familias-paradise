"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { AscendFormState } from "@/components/ascend/AscendNoteForm";
import { ascendErrorCopy, recordForStudent } from "@/lib/ascend/write";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

/**
 * The tutor records a conversation, an exploration or a piece of evidence on a student's
 * Paradise Ascend path. The action re-reads the actor; the database decides whether this
 * person tutors the student (insert policy) and whether the student is in Global Secondary
 * (guard). Logs carry the code, never the sentence.
 */
export async function recordAscendAction(
  prev: AscendFormState,
  form: FormData,
): Promise<AscendFormState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const studentId = String(form.get("studentId") ?? "");
  try {
    await recordForStudent(actor, now, {
      studentId,
      step: String(form.get("step") ?? "") as never,
      kind: String(form.get("kind") ?? "") as never,
      route: String(form.get("route") ?? "") as never,
      note: String(form.get("note") ?? ""),
      occurredOn: String(form.get("occurredOn") ?? "") || undefined,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      return {
        error:
          issue?.path[0] === "note"
            ? issue.message
            : issue?.path[0] === "occurredOn"
              ? "Revise la fecha."
              : "Elija qué es y en qué paso.",
      };
    }
    const copy = ascendErrorCopy(error);
    if (copy) return { error: copy };
    log.error("docente.ascend_record.failed", error);
    return { error: "No pudimos guardar. Intente de nuevo en unos minutos." };
  }
  revalidatePath(`/docente/estudiante/${studentId}`);
  revalidatePath("/docente/ascend");
  return { ok: (prev.ok ?? 0) + 1 };
}
