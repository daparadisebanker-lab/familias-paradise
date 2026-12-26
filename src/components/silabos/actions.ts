"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { bimesterName } from "@/lib/academics/bimesters";
import { requireStaff } from "@/lib/auth/guards";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";
import {
  bimesterInput,
  courseId,
  courseSlug,
  MAX_LEFTOVER,
  MAX_PASTE,
  returnNoteInput,
  unitsInput,
  voiceInput,
} from "@/lib/syllabus/model";
import {
  decide,
  loadCourse,
  saveDraft,
  savePasted,
  saveVoice,
  START_FROM,
  startDraft,
  syllabusProblem,
  type Decision,
} from "@/lib/syllabus/store";

/** What a person does with a syllabus. The database checks who writes and who reviews. */
export type SyllabusState = { error?: string; saved?: string };

const WRITERS = ["teacher", "tutor", "coordinator"] as const;
const course = z.string().transform((s, ctx) => {
  const id = courseId(s);
  if (!id) ctx.addIssue({ code: "custom", message: "Revise el curso." });
  return id ?? z.NEVER;
});
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Revise los datos.";
const failed = (what: string, error: unknown): SyllabusState => {
  log.warn(what, { errorCode: errorCode(error) });
  return { error: syllabusProblem(error) };
};

export async function voiceAction(_prev: SyllabusState, form: FormData): Promise<SyllabusState> {
  const actor = await requireStaff(WRITERS);
  const now = (await requestClock()).now();
  const d = z
    .object({ course, voice: voiceInput })
    .safeParse({ course: form.get("course"), voice: form.get("voice") });
  if (!d.success) return { error: first(d.error) };
  try {
    await saveVoice(actor, d.data.course, d.data.voice, now);
  } catch (error) {
    return failed("syllabi.voice_failed", error);
  }
  refresh();
  return { saved: "Guardada." };
}

export async function startAction(_prev: SyllabusState, form: FormData): Promise<SyllabusState> {
  const actor = await requireStaff(WRITERS);
  const now = (await requestClock()).now();
  const d = z
    .object({ course, bimester: bimesterInput, from: z.enum(START_FROM) })
    .safeParse(Object.fromEntries(form));
  if (!d.success) return { error: first(d.error) };
  try {
    const detail = await loadCourse(actor, d.data.course, now);
    if (!detail) return { error: "Revise el curso." };
    await startDraft(actor, detail, d.data.bimester, d.data.from, now);
  } catch (error) {
    return failed("syllabi.start_failed", error);
  }
  redirect(`/silabos/${courseSlug(d.data.course)}/editar?b=${d.data.bimester}`);
}

export async function saveDraftAction(
  _prev: SyllabusState,
  form: FormData,
): Promise<SyllabusState> {
  const actor = await requireStaff(WRITERS);
  const now = (await requestClock()).now();
  let units: unknown;
  try {
    units = JSON.parse(String(form.get("units") ?? ""));
  } catch {
    return { error: "Revise las unidades." };
  }
  const d = z
    .object({
      course,
      bimester: bimesterInput,
      units: unitsInput,
      leftover: z.string().trim().max(MAX_LEFTOVER, "Hay demasiadas líneas sin lugar."),
    })
    .safeParse({
      course: form.get("course"),
      bimester: form.get("bimester"),
      leftover: form.get("leftover") ?? "",
      units,
    });
  if (!d.success) return { error: first(d.error) };
  const submit = form.get("intent") === "enviar";
  const { course: subjectId, ...rest } = d.data;
  try {
    await saveDraft(actor, { subjectId, ...rest, submit }, now);
  } catch (error) {
    return failed("syllabi.save_failed", error);
  }
  if (submit) redirect(`/silabos/${courseSlug(subjectId)}?b=${rest.bimester}`);
  refresh();
  return { saved: "Borrador guardado." };
}

export async function pasteAction(_prev: SyllabusState, form: FormData): Promise<SyllabusState> {
  const actor = await requireStaff(WRITERS);
  const now = (await requestClock()).now();
  const d = z
    .object({
      course,
      bimester: bimesterInput,
      text: z.string().max(MAX_PASTE, "El texto es muy largo. Péguelo por bimestres."),
    })
    .safeParse(Object.fromEntries(form));
  if (!d.success) return { error: first(d.error) };
  let found: number[];
  try {
    found = await savePasted(actor, { ...d.data, subjectId: d.data.course }, now);
  } catch (error) {
    return failed("syllabi.paste_failed", error);
  }
  redirect(`/silabos/${courseSlug(d.data.course)}/editar?b=${found[0]}`);
}

export async function decideAction(_prev: SyllabusState, form: FormData): Promise<SyllabusState> {
  const actor = await requireStaff([...WRITERS, "leadership"]);
  const now = (await requestClock()).now();
  const id = z.uuid().safeParse(form.get("id"));
  const bimester = bimesterInput.safeParse(form.get("bimester"));
  if (!id.success || !bimester.success) return { error: "Revise el sílabo." };
  let decision: Decision;
  const kind = form.get("intent");
  if (kind === "devolver") {
    const note = returnNoteInput.safeParse(form.get("note") ?? "");
    if (!note.success) return { error: first(note.error) };
    decision = { kind, note: note.data };
  } else if (kind === "publicar" || kind === "retirar") decision = { kind };
  else return { error: "Revise el sílabo." };
  try {
    await decide(actor, id.data, decision, now);
  } catch (error) {
    return failed("syllabi.decision_failed", error);
  }
  refresh();
  return {
    saved: {
      publicar: `El ${bimesterName(bimester.data)} ya está publicado.`,
      devolver: "Devuelto con su nota.",
      retirar: "Es un borrador otra vez.",
    }[decision.kind],
  };
}
