"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { familyInput } from "@/lib/admission/model";
import { answerInvitation, eraseInvitation, markOpened } from "@/lib/admission/store";
import { isProductionRuntime } from "@/lib/env";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

import { openedCookie } from "./cookie";

/** What a visiting family does with its link. The token is the credential, checked each time. */
export type FamilyState = { error?: string } | null;

const tokenOf = (form: FormData) => String(form.get("token") ?? "");
const RETRY = "No pudimos guardarlo. Intente de nuevo en unos minutos.";

export async function openAction(_p: FamilyState, form: FormData): Promise<FamilyState> {
  const token = tokenOf(form);
  const now = (await requestClock()).now();
  let id: string | undefined;
  let approved = false;
  let expires = now;
  try {
    const i = await markOpened(token, now);
    id = i?.id;
    approved = i?.moment?.status === "aprobado";
    expires = i?.expiresAt ?? now;
  } catch (error) {
    log.warn("admission.open_failed", { errorCode: errorCode(error) });
    return { error: "No pudimos abrirla. Intente de nuevo en unos minutos." };
  }
  if (!id) redirect(`/invitacion/${encodeURIComponent(token)}`);
  // Remembers on this device what was opened: the invitation, then the Momento.
  const c = openedCookie(id, approved);
  (await cookies()).set(c.name, c.value, {
    httpOnly: true,
    secure: isProductionRuntime(),
    sameSite: "lax",
    path: "/invitacion",
    maxAge: Math.max(60, Math.round((expires.getTime() - now.getTime()) / 1000)),
  });
  redirect(`/invitacion/${token}?abre=1`);
}

export async function answerAction(_p: FamilyState, form: FormData): Promise<FamilyState> {
  const token = tokenOf(form);
  const d = familyInput.safeParse({
    words: form.get("words") ?? "",
    consent: form.get("consent") ?? undefined,
  });
  if (!d.success) return { error: d.error.issues[0]?.message ?? RETRY };
  try {
    await answerInvitation(
      token,
      { words: d.data.words, consent: d.data.consent === "si" },
      (await requestClock()).now(),
    );
  } catch (error) {
    log.warn("admission.answer_failed", { errorCode: errorCode(error) });
    return { error: RETRY };
  }
  redirect(`/invitacion/${token}`);
}

export async function eraseAction(_p: FamilyState, form: FormData): Promise<FamilyState> {
  try {
    await eraseInvitation(tokenOf(form), (await requestClock()).now());
  } catch (error) {
    log.warn("admission.erase_failed", { errorCode: errorCode(error) });
    return { error: "No pudimos borrarla. Intente de nuevo en unos minutos." };
  }
  redirect("/invitacion/borrada");
}
