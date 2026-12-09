"use server";

import { redirect } from "next/navigation";

import { accessTokenSchema, exchangeAccessLink } from "@/lib/auth/links";
import { setSessionCookie } from "@/lib/auth/cookies";
import { AuthError } from "@/lib/auth/errors";
import { getActor } from "@/lib/auth/guards";
import { createSession } from "@/lib/auth/sessions";
import { markWindowOpened, reissueAccessLink } from "@/lib/delivery/access";
import { env } from "@/lib/env";
import { errorCode, log } from "@/lib/log";
import { getMessenger } from "@/lib/ports";
import { requestClock } from "@/lib/request-clock";

export type PressState = { error: "generic" } | null;

/**
 * The guardian pressed "Abrir la ventana": spend the link (single use), start a long-lived
 * session on this device (90 days) and land on the week's window, or on the family home
 * when the message carried several. Any refusal re-renders /e/[token], which shows the
 * link's state (used, expired, not verified) without spending anything.
 */
export async function exchangeLinkAction(_prev: PressState, form: FormData): Promise<PressState> {
  const token = accessTokenSchema.safeParse(form.get("token"));
  if (!token.success) redirect("/entrar");
  const actor = await getActor();
  // A device already signed in as someone else never switches person through a link.
  if (actor.kind !== "anonymous") redirect(`/e/${token.data}`);
  const clock = await requestClock();
  let target: string;
  try {
    const link = await exchangeAccessLink(token.data, { clock });
    const session = await createSession({ kind: "guardian", id: link.guardianId }, "link", clock);
    await setSessionCookie(session);
    // E5-06: opening the link to one window is its first open (first time only).
    if (link.windowId) await markWindowOpened(session.actor, link.windowId);
    target = link.windowId ? `/ventana/${link.windowId}` : "/";
  } catch (error) {
    if (error instanceof AuthError) redirect(`/e/${token.data}`);
    log.error("auth.link.failed", error, { errorCode: errorCode(error) });
    return { error: "generic" };
  }
  redirect(target);
}

export type ReissueState =
  | null
  | { status: "sent"; channel: "whatsapp" | "email"; hint: string; expiresAt: string }
  | { status: "rate_limited" | "no_channel" | "still_valid" | "invalid" | "generic" };

/** E6-09: one tap re-sends a new personal link to the channel on file. */
export async function reissueLinkAction(
  _prev: ReissueState,
  form: FormData,
): Promise<ReissueState> {
  const token = accessTokenSchema.safeParse(form.get("token"));
  if (!token.success) return { status: "invalid" };
  try {
    const result = await reissueAccessLink(token.data, {
      clock: await requestClock(),
      messenger: getMessenger(),
      appUrl: env().APP_URL,
    });
    if (result.status === "sent") {
      return { ...result, expiresAt: result.expiresAt.toISOString() };
    }
    return result;
  } catch (error) {
    log.error("delivery.link.reissue_failed", error, { errorCode: errorCode(error) });
    return { status: "generic" };
  }
}
