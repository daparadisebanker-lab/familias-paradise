"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { inviteInput, momentInput, returnInput } from "@/lib/admission/model";
import {
  approveMoment,
  deleteInvitation,
  invite,
  markVisited,
  renewLink,
  returnMoment,
  saveMoment,
} from "@/lib/admission/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

/** The team's writes in admission. Logs carry a code: never a name, a family or a word. */
export type AdmissionState = { error?: string; saved?: number };

const start = async () => ({
  actor: await requireStaff(AREA_ROLES.admision),
  now: (await requestClock()).now(),
});
function failed(error: unknown): AdmissionState {
  log.warn("admission.write_failed", { errorCode: errorCode(error) });
  const m = error instanceof Error ? error.message : "";
  if (/visit_past/.test(m)) return { error: "Elija una hora que todavía no pasó." };
  if (/consent_required/.test(m))
    return { error: "La familia todavía no autoriza que se escriba sobre su hijo." };
  if (/author_only/.test(m)) return { error: "Solo quien lo escribió puede cambiarlo." };
  if (/moment_final/.test(m)) return { error: "Este Momento ya se aprobó: no se cambia." };
  if (/approver_refused/.test(m))
    return { error: "Lo aprueba otra persona: coordinación de la etapa o dirección." };
  if (/not_changed/.test(m))
    return { error: "Alguien lo cambió mientras usted lo leía. Vuelva a cargar la página." };
  if (/row-level security/.test(m)) return { error: "Usted no trabaja con esa etapa." };
  return { error: "No pudimos guardarlo. Intente de nuevo." };
}
const issue = (e: z.ZodError) => ({ error: e.issues[0]?.message ?? "Revise los datos." });

export async function inviteAction(_p: AdmissionState, form: FormData): Promise<AdmissionState> {
  const { actor, now } = await start();
  const d = inviteInput.safeParse(Object.fromEntries(form));
  if (!d.success) return issue(d.error);
  let id: string;
  try {
    id = await invite(actor, d.data, now);
  } catch (error) {
    return failed(error);
  }
  redirect(`/admision/${id}`);
}

export async function momentAction(_p: AdmissionState, form: FormData): Promise<AdmissionState> {
  const { actor, now } = await start();
  const d = momentInput.safeParse(Object.fromEntries(form));
  if (!d.success) return issue(d.error);
  try {
    await saveMoment(actor, d.data, now);
  } catch (error) {
    return failed(error);
  }
  refresh();
  return { saved: now.getTime() };
}

const approveInput = z.object({ id: z.uuid(), version: z.coerce.number().int().positive() });
export async function approveAction(_p: AdmissionState, form: FormData): Promise<AdmissionState> {
  const { actor, now } = await start();
  const d = approveInput.safeParse(Object.fromEntries(form));
  if (!d.success) return issue(d.error);
  try {
    await approveMoment(actor, d.data.id, d.data.version, now);
  } catch (error) {
    return failed(error);
  }
  refresh();
  return { saved: now.getTime() };
}

export async function returnAction(_p: AdmissionState, form: FormData): Promise<AdmissionState> {
  const { actor, now } = await start();
  const d = returnInput.safeParse(Object.fromEntries(form));
  if (!d.success) return issue(d.error);
  try {
    await returnMoment(actor, d.data.id, d.data.note);
  } catch (error) {
    return failed(error);
  }
  refresh();
  return { saved: now.getTime() };
}

const oneInput = z.object({ id: z.uuid(), does: z.enum(["visitaron", "enlace", "borrar"]) });
export async function recordAction(_p: AdmissionState, form: FormData): Promise<AdmissionState> {
  const { actor, now } = await start();
  const d = oneInput.safeParse(Object.fromEntries(form));
  if (!d.success) return issue(d.error);
  try {
    if (d.data.does === "visitaron") await markVisited(actor, d.data.id, now);
    else if (d.data.does === "enlace") await renewLink(actor, d.data.id);
    else await deleteInvitation(actor, d.data.id);
  } catch (error) {
    return failed(error);
  }
  if (d.data.does === "borrar") redirect("/admision");
  refresh();
  return { saved: now.getTime() };
}
