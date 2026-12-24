"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";

import { announcementInput } from "@/lib/announcements/model";
import {
  decideAnnouncement,
  markAnnouncementSeen,
  saveAnnouncement,
} from "@/lib/announcements/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { limaDateKey } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

/** Who prepares announcements: coordination, leadership and the office. */
const PREPARE = [...AREA_ROLES.direccion, ...AREA_ROLES.admin];

export type AnnouncementFormState = { error?: string };

/** Saves the text; with «enviar» it goes to leadership for approval. */
export async function saveAnnouncementAction(
  _prev: AnnouncementFormState,
  form: FormData,
): Promise<AnnouncementFormState> {
  const actor = await requireStaff(PREPARE);
  const now = (await requestClock()).now();
  const id = z.uuid().safeParse(form.get("id"));
  const parsed = announcementInput.safeParse({
    kind: form.get("kind"),
    title: form.get("title") ?? "",
    body: form.get("body") ?? "",
    to: form.get("to") ?? "",
    from: form.get("from") ?? "",
    until: form.get("until") ?? "",
    link: form.get("link") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revise el formulario." };
  if (parsed.data.until < limaDateKey(now)) return { error: "El último día ya pasó." };
  const submit = form.get("intent") === "enviar";
  try {
    await saveAnnouncement(actor, id.success ? id.data : null, parsed.data, submit, now);
  } catch (error) {
    log.warn("announcements.save_failed", { errorCode: errorCode(error) });
    return { error: "No pudimos guardarlo. Intente de nuevo." };
  }
  const base = actor.role === "admin" ? "/admin/comunicados" : "/direccion/comunicados";
  redirect(`${base}?ok=${submit ? "enviado" : "guardado"}`);
}

export type DecisionState = { error?: string };

const decision = z
  .object({
    id: z.uuid(),
    version: z.coerce.number().int().positive(),
    intent: z.enum(["aprobar", "devolver", "retirar"]),
    note: z.string().trim().max(300, "Hasta 300 letras."),
  })
  .refine((d) => d.intent !== "devolver" || d.note.length >= 3, "Escriba qué debe cambiar.");

/** Leadership approves or returns the exact version on screen; a sent one can be withdrawn. */
export async function decideAnnouncementAction(
  _prev: DecisionState,
  form: FormData,
): Promise<DecisionState> {
  const parsed = decision.safeParse({
    id: form.get("id"),
    version: form.get("version"),
    intent: form.get("intent"),
    note: form.get("note") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revise el dato." };
  const { id, version, intent, note } = parsed.data;
  const actor = await requireStaff(intent === "retirar" ? PREPARE : ["leadership"]);
  try {
    const done = await decideAnnouncement(
      actor,
      id,
      version,
      intent === "devolver" ? { kind: intent, note } : { kind: intent },
      (await requestClock()).now(),
    );
    refresh();
    return done === "cambio"
      ? { error: "El texto cambió mientras lo leía. Revise la versión nueva." }
      : {};
  } catch (error) {
    log.warn("announcements.decision_failed", { errorCode: errorCode(error) });
    return { error: "No pudimos guardarlo. Intente de nuevo." };
  }
}

/** A guardian closed the pop-up. Nothing on the page changes: no refresh. */
export async function markAnnouncementSeenAction(id: string): Promise<void> {
  const actor = await requireConsentedGuardian();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return;
  try {
    await markAnnouncementSeen(actor, parsed.data, (await requestClock()).now());
  } catch (error) {
    log.warn("announcements.seen_failed", { errorCode: errorCode(error) });
  }
}
