"use server";

import { z } from "zod";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { errorCode, log } from "@/lib/log";

import { saveChildWords } from "./child-words";
import { copyForError, GENERIC_ERROR } from "./errors";

/**
 * E9-02 seam for the capture and review screens: the Global Primary child's own sentence
 * and their agreement to share it, recorded by the teacher. Mount <ChildWordsCapture
 * windowId=… /> from src/components/student; it posts here. The actor is re-read on the
 * server and RLS limits the write to the actor's sections. Editing an approved window sends
 * it back to 'borrador' (the approval gate), which the result reports.
 */
export type ChildWordsState =
  | { status: "idle" }
  | { status: "saved"; words: string | null; agreed: boolean; windowStatus: string }
  | { status: "error"; error: string };

export async function saveChildWordsAction(
  _prev: ChildWordsState,
  form: FormData,
): Promise<ChildWordsState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  try {
    const result = await saveChildWords(actor, {
      windowId: String(form.get("windowId") ?? ""),
      words: String(form.get("words") ?? "").trim(),
      agreed: form.get("agreed") === "si",
    });
    return {
      status: "saved",
      words: result.words,
      agreed: result.agreed,
      windowStatus: result.status,
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      return {
        status: "error",
        error:
          issue?.code === "too_small"
            ? "Escriba al menos unas palabras, o quite el acuerdo."
            : (issue?.message ?? "Revise el texto."),
      };
    }
    const copy = copyForError(error);
    if (copy) return { status: "error", error: copy };
    if (/^not_found/.test(error instanceof Error ? error.message : "")) {
      return { status: "error", error: "No encontramos esa ventana en sus secciones." };
    }
    log.error("child_words.save.failed", { errorCode: errorCode(error) });
    return { status: "error", error: GENERIC_ERROR };
  }
}
