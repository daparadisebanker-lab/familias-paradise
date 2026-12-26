"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { errorCode, log } from "@/lib/log";
import { isFamilyPart, PART_INPUT, PARTS, readPart, type Part } from "@/lib/profile/model";
import { confirmRecord, decide, propose, record, withdraw } from "@/lib/profile/store";
import { requestClock } from "@/lib/request-clock";

/** The profile's writes. Logs carry a code: never a name, a number or an address. */
export type ProfileState = { error?: string; saved?: number };

const now = async () => (await requestClock()).now();
const FAILED = "No pudimos guardarlo. Intente de nuevo en unos minutos.";
function failed(error: unknown): ProfileState {
  log.warn("profile.write_failed", { errorCode: errorCode(error) });
  return { error: FAILED };
}
const issue = (e: z.ZodError): ProfileState => ({
  error: e.issues[0]?.message ?? "Revise los datos.",
});

/** The family gives or corrects a part, and says for which of its children. */
export async function giveAction(_p: ProfileState, form: FormData): Promise<ProfileState> {
  const actor = await requireConsentedGuardian();
  const part = form.get("part");
  const student = z.uuid().safeParse(form.get("studentId"));
  const siblings = z.array(z.uuid()).max(9).safeParse(form.getAll("siblings"));
  if (!isFamilyPart(part) || !student.success || !siblings.success)
    return { error: "Revise los datos." };
  const data = PART_INPUT[part].safeParse(readPart(part, form));
  if (!data.success) return issue(data.error);
  try {
    // An identity belongs to one child; a home and the people to call may be shared.
    const ids = part === "identidad" ? [student.data] : [student.data, ...siblings.data];
    await propose(actor, part, ids, data.data as never, await now());
  } catch (error) {
    return failed(error);
  }
  redirect(`/ficha/${student.data}#${part}`);
}

export async function confirmAction(_p: ProfileState, form: FormData): Promise<ProfileState> {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "Revise los datos." };
  try {
    await confirmRecord(actor, id.data, await now());
  } catch (error) {
    return failed(error);
  }
  refresh();
  return {};
}

export async function withdrawAction(_p: ProfileState, form: FormData): Promise<ProfileState> {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "Revise los datos." };
  try {
    await withdraw(actor, id.data);
  } catch (error) {
    return failed(error);
  }
  refresh();
  return {};
}

const noteInput = z
  .string()
  .trim()
  .min(3, "Escriba a la familia qué hay que corregir.")
  .max(300, "Hasta 300 letras.");
/** The office accepts, or returns with a note the family reads. */
export async function decideAction(_p: ProfileState, form: FormData): Promise<ProfileState> {
  const actor = await requireStaff(AREA_ROLES.admin);
  const batch = z.uuid().safeParse(form.get("batch"));
  if (!batch.success) return { error: "Revise los datos." };
  const accept = form.get("intent") === "aceptar";
  const note = accept ? null : noteInput.safeParse(form.get("note") ?? "");
  if (note && !note.success) return issue(note.error);
  try {
    const n = await decide(
      actor,
      batch.data,
      note ? { accept: false, note: note.data } : { accept: true },
      await now(),
    );
    if (n === 0) return { error: "La familia ya lo cambió. Vuelva a cargar la página." };
  } catch (error) {
    return failed(error);
  }
  refresh();
  return {};
}

/** The office records a value itself. */
export async function recordAction(_p: ProfileState, form: FormData): Promise<ProfileState> {
  const actor = await requireStaff(AREA_ROLES.admin);
  const part = z.enum(PARTS).safeParse(form.get("part"));
  const student = z.uuid().safeParse(form.get("studentId"));
  const household = z.coerce.number().int().min(0).max(9).safeParse(form.get("household"));
  if (!part.success || !student.success || !household.success)
    return { error: "Revise los datos." };
  const data = PART_INPUT[part.data].safeParse(readPart(part.data, form));
  if (!data.success) return issue(data.error);
  try {
    await record(
      actor,
      part.data as Part,
      student.data,
      household.data,
      data.data as never,
      await now(),
    );
  } catch (error) {
    return failed(error);
  }
  redirect(`/perfil/${student.data}#administracion`);
}
