import { z } from "zod";

import { withActor, type Actor } from "@/lib/db";
import { LIMITS, text } from "@/lib/domain/schemas";
import { DELIVERED } from "@/lib/domain/window-state";
import type { WindowStatus } from "@/lib/domain/enums";

import { getClock } from "@/lib/ports";
import { recheck } from "@/lib/review/service";

import { StudentError } from "./errors";

/**
 * E9-02: in Global Primary the child adds one sentence to the window, and agrees to share it.
 * The child does not sign in: the teacher captures the sentence on the child's behalf, with
 * the child, and records the agreement. Data lives on the window (child_words,
 * child_agreed_to_share; the CHECK windows_child_words_agreement refuses words without
 * agreement). Runs as the teacher (withActor): only staff of the section can write.
 *
 * Mount <ChildWordsCapture> (src/components/student) and its server action
 * (src/lib/student/child-words-action.ts) in the capture or review screen.
 */
export const childWordsInput = z
  .object({
    windowId: z.uuid(),
    words: z.union([text(LIMITS.childWords, 2), z.literal("").transform(() => null)]).nullable(),
    agreed: z.boolean(),
  })
  .transform((v) => ({
    ...v,
    // No agreement, no words: what the child did not agree to share is not kept.
    words: v.agreed ? v.words : null,
  }));
export type ChildWordsInput = z.input<typeof childWordsInput>;

export type StaffRef = Extract<Actor, { kind: "staff" }>;

export interface ChildWordsResult {
  words: string | null;
  agreed: boolean;
  /** Editing an approved window sends it back to the tutor (status after the save). */
  status: WindowStatus;
}

const RECHECKABLE = new Set<WindowStatus>(["borrador", "marcado", "listo"]);

export async function saveChildWords(
  actor: StaffRef,
  raw: ChildWordsInput,
  now: Date = getClock().now(),
): Promise<ChildWordsResult> {
  const input = childWordsInput.parse(raw);
  return withActor(actor, async (tx) => {
    const w = await tx.maybeOne<{
      status: WindowStatus;
      stage_variant: string;
      drafted_by: string | null;
    }>("select status, stage_variant, drafted_by from public.windows where id = $1 for update", [
      input.windowId,
    ]);
    if (!w) throw new Error("not_found: window");
    if (w.stage_variant !== "global_primary") throw new StudentError("child_words_wrong_stage");
    if (DELIVERED.has(w.status) || w.status === "descartado") {
      throw new StudentError("child_words_window_not_editable");
    }
    const row = await tx.one<{
      child_words: string | null;
      child_agreed_to_share: boolean;
      status: WindowStatus;
    }>(
      `update public.windows set child_words = $2, child_agreed_to_share = $3
        where id = $1 returning child_words, child_agreed_to_share, status`,
      [input.windowId, input.words, input.agreed],
    );
    // A drafted window (or one whose approval this edit just invalidated) goes through the
    // same re-check as a tutor's edit: Drafting's checks, listo or marcado, a 'revisar'
    // request. Before the draft exists there is nothing to check yet.
    let status = row.status;
    if (w.drafted_by !== null && RECHECKABLE.has(row.status)) {
      status = (await recheck(tx, actor, input.windowId, now)).status;
    }
    // Who recorded the child's agreement, and when (ids only, no content).
    await tx.query("select app.audit($1, 'windows', $2, $3::jsonb)", [
      "window.child_words_recorded",
      input.windowId,
      JSON.stringify({ agreed: input.agreed, has_words: input.words !== null }),
    ]);
    return { words: row.child_words, agreed: row.child_agreed_to_share, status };
  });
}

export async function readChildWords(
  actor: StaffRef,
  windowId: string,
): Promise<{ words: string | null; agreed: boolean; firstName: string } | null> {
  return withActor(actor, (tx) =>
    tx.maybeOne(
      `select w.child_words as words, w.child_agreed_to_share as agreed, st.first_name as "firstName"
         from public.windows w join public.students st on st.id = w.student_id
        where w.id = $1 and w.stage_variant = 'global_primary'`,
      [windowId],
    ),
  );
}
