"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { limaDateKey } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";
import { followupInput, noteInput, openInput } from "@/lib/wellbeing/model";
import {
  acknowledgeReferral,
  addFollowup,
  addNote,
  closeCase,
  finishFollowup,
  openCase,
} from "@/lib/wellbeing/store";

/** Bienestar's writes. Logs carry a code, never a name, a case's id or a word of a note. */
export type WellbeingState = { error?: string; saved?: number };

const start = async () => ({
  actor: await requireStaff(AREA_ROLES.bienestar),
  now: (await requestClock()).now(),
});
function failed(error: unknown): WellbeingState {
  log.warn("wellbeing.write_failed", { errorCode: errorCode(error) });
  const message = error instanceof Error ? error.message : "";
  if (/followup_pending/.test(message))
    return { error: "Queda un seguimiento pendiente. Márquelo como hecho antes de cerrar." };
  if (/case_closed/.test(message)) return { error: "Este caso ya está cerrado." };
  return { error: "No pudimos guardarlo. Intente de nuevo." };
}
const issue = (e: z.ZodError) => ({ error: e.issues[0]?.message ?? "Revise los datos." });

export async function openCaseAction(_p: WellbeingState, form: FormData): Promise<WellbeingState> {
  const { actor, now } = await start();
  const d = openInput.safeParse(Object.fromEntries(form));
  if (!d.success) return issue(d.error);
  let id: string;
  try {
    id = await openCase(actor, d.data, now);
  } catch (error) {
    return failed(error);
  }
  redirect(`/bienestar/caso/${id}`);
}

export async function noteAction(_p: WellbeingState, form: FormData): Promise<WellbeingState> {
  const { actor, now } = await start();
  const d = noteInput.safeParse(Object.fromEntries(form));
  if (!d.success) return issue(d.error);
  try {
    await addNote(actor, d.data, now);
  } catch (error) {
    return failed(error);
  }
  refresh();
  return { saved: now.getTime() };
}

export async function followupAction(_p: WellbeingState, form: FormData): Promise<WellbeingState> {
  const { actor, now } = await start();
  const d = followupInput.safeParse(Object.fromEntries(form));
  if (!d.success) return issue(d.error);
  if (d.data.dueOn < limaDateKey(now)) return { error: "Elija hoy o un día que venga." };
  try {
    await addFollowup(actor, d.data, now);
  } catch (error) {
    return failed(error);
  }
  refresh();
  return { saved: now.getTime() };
}

const byId =
  (
    work: (
      actor: Awaited<ReturnType<typeof start>>["actor"],
      id: string,
      now: Date,
    ) => Promise<void>,
  ) =>
  async (form: FormData): Promise<WellbeingState> => {
    const { actor, now } = await start();
    const id = z.uuid().safeParse(form.get("id"));
    if (!id.success) return { error: "Revise los datos." };
    try {
      await work(actor, id.data, now);
    } catch (error) {
      return failed(error);
    }
    refresh();
    return {};
  };

export async function acknowledgeAction(_p: WellbeingState, form: FormData) {
  return byId(acknowledgeReferral)(form);
}
export async function finishAction(_p: WellbeingState, form: FormData) {
  return byId(finishFollowup)(form);
}
export async function closeAction(_p: WellbeingState, form: FormData) {
  return byId(closeCase)(form);
}
