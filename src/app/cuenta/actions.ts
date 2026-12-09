"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { clearSessionCookie } from "@/lib/auth/cookies";
import { getActor, requireGuardian } from "@/lib/auth/guards";
import { revokeAllSessions, revokeSession } from "@/lib/auth/sessions";
import { AccountError, requestDeletion, savePreferences } from "@/lib/consent/account";
import { recordConsentAnswers, getConsentOverview, ConsentError } from "@/lib/consent/service";
import { CONSENT_KINDS } from "@/lib/domain/enums";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

export async function signOut(): Promise<void> {
  const actor = await getActor();
  if (actor.kind !== "anonymous" && actor.sessionId)
    await revokeSession(actor.sessionId, await requestClock());
  await clearSessionCookie();
  redirect("/entrar");
}

/** Sign out on every device: every session of this person ends (E1-08). */
export async function signOutEverywhere(): Promise<void> {
  const actor = await getActor();
  if (actor.kind !== "anonymous")
    await revokeAllSessions({ kind: actor.kind, id: actor.id }, await requestClock());
  await clearSessionCookie();
  redirect("/entrar");
}

/**
 * The consent step: one radio pair per child and kind, named "c:<kind>:<studentId>".
 * Every question in force must be answered; the data consent must be "sí" to continue.
 */
export async function saveConsents(form: FormData): Promise<void> {
  const actor = await requireGuardian();
  const clock = await requestClock();
  const now = clock.now();
  const overview = await getConsentOverview(actor, now);
  const answers: { studentId: string; kind: (typeof CONSENT_KINDS)[number]; grant: boolean }[] = [];
  let missing = 0;
  for (const cell of overview.cells) {
    const raw = form.get(`c:${cell.kind}:${cell.studentId}`);
    if (raw !== "si" && raw !== "no") {
      missing += 1;
      continue;
    }
    answers.push({ studentId: cell.studentId, kind: cell.kind, grant: raw === "si" });
  }
  const from = z.enum(["acceso", "cuenta"]).catch("cuenta").parse(form.get("desde"));
  if (missing > 0) redirect(`/cuenta/autorizaciones?desde=${from}&error=faltan`);
  try {
    await recordConsentAnswers(actor, answers, now);
  } catch (error) {
    if (!(error instanceof ConsentError))
      log.error("consent.save.failed", { errorCode: errorCode(error) });
    redirect(`/cuenta/autorizaciones?desde=${from}&error=guardar`);
  }
  const after = await getConsentOverview(actor, now);
  if (after.pending.length > 0) redirect(`/cuenta/autorizaciones?desde=${from}&error=datos`);
  redirect(from === "acceso" ? "/" : "/cuenta?hecho=autorizaciones#autorizaciones");
}

export async function savePreferencesAction(form: FormData): Promise<void> {
  const actor = await requireGuardian();
  const input = {
    channel: form.get("canal"),
    quiet: form.get("silencio") === "si",
    quietStart: String(form.get("desde") ?? "") || undefined,
    quietEnd: String(form.get("hasta") ?? "") || undefined,
  };
  try {
    await savePreferences(actor, input as Parameters<typeof savePreferences>[1]);
  } catch (error) {
    const code =
      error instanceof AccountError
        ? error.code
        : error instanceof z.ZodError
          ? "horario"
          : (log.error("account.preferences.failed", { errorCode: errorCode(error) }), "guardar");
    redirect(`/cuenta?error=${code}#avisos`);
  }
  redirect("/cuenta?hecho=avisos#avisos");
}

export async function requestDeletionAction(form: FormData): Promise<void> {
  const actor = await requireGuardian();
  const scope = String(form.get("alcance") ?? "todo");
  const parsed = z.uuid().safeParse(scope);
  try {
    await requestDeletion(
      actor,
      {
        studentId: parsed.success ? parsed.data : null,
        note: String(form.get("nota") ?? "").slice(0, 500) || undefined,
      },
      (await requestClock()).now(),
    );
  } catch (error) {
    const code =
      error instanceof AccountError
        ? error.code
        : (log.error("account.deletion.failed", { errorCode: errorCode(error) }), "guardar");
    redirect(`/cuenta/eliminar?error=${code}`);
  }
  redirect("/cuenta?hecho=solicitud#datos");
}
