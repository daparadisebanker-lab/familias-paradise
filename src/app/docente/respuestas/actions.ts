"use server";

import { refresh } from "next/cache";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { errorCode, log } from "@/lib/log";
import { acknowledgeConversation, acknowledgeReply } from "@/lib/replies/inbox";
import { requestClock } from "@/lib/request-clock";

/**
 * "Marcar como leída" (E7-03). A plain form post, so it works before the page hydrates.
 * Re-checks the actor; RLS decides whether the reply is theirs to acknowledge.
 */
export async function acknowledgeAction(form: FormData): Promise<void> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  try {
    await acknowledgeReply(actor, { replyId: String(form.get("replyId") ?? "") }, now);
  } catch (error) {
    log.warn("replies.acknowledge_failed", { errorCode: errorCode(error) });
  }
  refresh();
}

/** "Ya lo atiendo": the tutor takes up a family's request for a conversation. */
export async function acknowledgeConversationAction(form: FormData): Promise<void> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  try {
    await acknowledgeConversation(actor, { requestId: String(form.get("requestId") ?? "") }, now);
  } catch (error) {
    log.warn("conversations.acknowledge_failed", { errorCode: errorCode(error) });
  }
  refresh();
}
