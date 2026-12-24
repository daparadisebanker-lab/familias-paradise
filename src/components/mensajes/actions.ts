"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { AREA_ROLES, getActor, requireStaff } from "@/lib/auth/guards";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { inviteInput, noteInput, openInput, replyInput } from "@/lib/conversations/model";
import {
  addNote,
  closeConversation,
  invite,
  leave,
  openConversation,
  sendMessage,
} from "@/lib/conversations/store";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

/**
 * Conversations (SW-06). `sent` counts what was accepted, so a composer empties itself;
 * a refusal keeps the text the person wrote.
 */
export type ComposeState = { sent: number; error?: string };

const FAILED = "No pudimos enviarlo. Su texto sigue aquí: intente de nuevo.";
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Revise el formulario.";

async function attempt(
  prev: ComposeState,
  code: string,
  run: () => Promise<void>,
): Promise<ComposeState> {
  try {
    await run();
  } catch (error) {
    log.warn(code, { errorCode: errorCode(error) });
    return { sent: prev.sent, error: FAILED };
  }
  refresh();
  return { sent: prev.sent + 1 };
}

const now = async () => (await requestClock()).now();

/** A family starts a conversation about one of its children: it reaches the tutor. */
export async function openFamilyAction(_prev: ComposeState, form: FormData): Promise<ComposeState> {
  const actor = await requireConsentedGuardian();
  const parsed = openInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { sent: 0, error: firstIssue(parsed.error) };
  let id: string;
  try {
    id = await openConversation(actor, { ...parsed.data, guardianId: actor.id }, await now());
  } catch (error) {
    log.warn("conversations.open_failed", { errorCode: errorCode(error) });
    return { sent: 0, error: FAILED };
  }
  redirect(`/comunicacion/${id}`);
}

/** A teacher writes to one verified guardian of a student of their sections. */
export async function openStaffAction(_prev: ComposeState, form: FormData): Promise<ComposeState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const [studentId, guardianId] = String(form.get("familia") ?? "").split(":");
  const parsed = openInput
    .extend({ guardianId: z.uuid("Elija la familia.") })
    .safeParse({ ...Object.fromEntries(form), studentId, guardianId });
  if (!parsed.success) return { sent: 0, error: firstIssue(parsed.error) };
  let id: string;
  try {
    id = await openConversation(actor, parsed.data, await now());
  } catch (error) {
    log.warn("conversations.open_failed", { errorCode: errorCode(error) });
    return { sent: 0, error: FAILED };
  }
  redirect(`/docente/mensajes/${id}`);
}

/** A message the other side reads: the guardian's, or the school's. */
export async function replyAction(prev: ComposeState, form: FormData): Promise<ComposeState> {
  const who = await getActor();
  const actor =
    who.kind === "staff"
      ? await requireStaff(AREA_ROLES.docente)
      : await requireConsentedGuardian();
  const parsed = replyInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { sent: prev.sent, error: firstIssue(parsed.error) };
  return attempt(prev, "conversations.reply_failed", async () =>
    sendMessage(actor, parsed.data.id, parsed.data.body, await now()),
  );
}

/** An internal note: the family never sees it, nor that it exists. */
export async function noteAction(prev: ComposeState, form: FormData): Promise<ComposeState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const parsed = noteInput.safeParse({
    ...Object.fromEntries(form),
    answers: form.get("answers") || null,
  });
  if (!parsed.success) return { sent: prev.sent, error: firstIssue(parsed.error) };
  return attempt(prev, "conversations.note_failed", async () =>
    addNote(actor, parsed.data, await now()),
  );
}

export async function inviteAction(prev: ComposeState, form: FormData): Promise<ComposeState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const parsed = inviteInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { sent: prev.sent, error: firstIssue(parsed.error) };
  return attempt(prev, "conversations.invite_failed", async () =>
    invite(actor, parsed.data, await now()),
  );
}

export async function leaveAction(form: FormData): Promise<void> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const parsed = z.object({ id: z.uuid(), staffId: z.uuid() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  await leave(actor, parsed.data.id, parsed.data.staffId, await now());
  if (parsed.data.staffId === actor.id) redirect("/docente/mensajes");
  refresh();
}

export async function closeAction(form: FormData): Promise<void> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  await closeConversation(actor, id.data, await now());
  refresh();
}
