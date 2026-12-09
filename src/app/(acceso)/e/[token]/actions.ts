"use server";

import { redirect } from "next/navigation";

import { setSessionCookie } from "@/lib/auth/cookies";
import { AuthError, type AuthErrorCode } from "@/lib/auth/errors";
import { exchangeAccessLink } from "@/lib/auth/links";
import { createSession } from "@/lib/auth/sessions";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

export async function exchangeLinkAction(
  _prev: AuthErrorCode | null,
  form: FormData,
): Promise<AuthErrorCode | null> {
  const clock = await requestClock();
  let target: string;
  try {
    const link = await exchangeAccessLink(String(form.get("token") ?? ""), { clock });
    await setSessionCookie(
      await createSession({ kind: "guardian", id: link.guardianId }, "link", clock),
    );
    target = link.windowId ? `/ventana/${link.windowId}` : "/";
  } catch (error) {
    if (error instanceof AuthError) return error.code;
    log.error("auth.link.failed", { errorCode: errorCode(error) });
    return "link_invalid";
  }
  redirect(target);
}
