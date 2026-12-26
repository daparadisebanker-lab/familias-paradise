"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireStaff } from "@/lib/auth/guards";
import { limaDateKey } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";
import { blockInput } from "@/lib/timetable/model";
import { clearBlock, publishTimetable, saveBlock, startDraft } from "@/lib/timetable/store";

/** The coordinator's edits. The database checks the stage, the course, the teacher and clashes. */
export type TimetableState = { error?: string };

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const REASONS: [RegExp, string][] = [
  [/timetable_clash/, "Hay cruces. Resuélvalos antes de publicar."],
  [/timetable_empty/, "El horario está vacío."],
  [/teacher_not_in_section/, "Esa persona no enseña en la sección. La oficina la asigna."],
];
function copyFor(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return (
    REASONS.find(([p]) => p.test(message))?.[1] ?? "No pudimos guardar el cambio. Intente de nuevo."
  );
}

export async function startDraftAction(
  _prev: TimetableState,
  form: FormData,
): Promise<TimetableState> {
  const actor = await requireStaff(["coordinator"]);
  const now = (await requestClock()).now();
  const id = z.uuid().safeParse(form.get("sectionId"));
  if (!id.success) return { error: "Revise la sección." };
  try {
    await startDraft(actor, id.data, limaDateKey(now), now);
  } catch (error) {
    log.warn("timetables.draft_failed", { errorCode: errorCode(error) });
    return { error: copyFor(error) };
  }
  redirect(`/docente/horario/${id.data}?editar=1`);
}

export async function saveBlockAction(
  _prev: TimetableState,
  form: FormData,
): Promise<TimetableState> {
  const actor = await requireStaff(["coordinator"]);
  const parsed = blockInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revise la hora." };
  const d = parsed.data;
  const clear = form.get("intent") === "liberar";
  if (!clear && !d.subjectId && d.activity.length < 2)
    return { error: "Elija un curso o escriba la actividad." };
  if (!clear && d.room.length === 1) return { error: "Escriba el nombre completo del ambiente." };
  try {
    if (clear) await clearBlock(actor, d);
    else await saveBlock(actor, d);
  } catch (error) {
    log.warn("timetables.block_failed", { errorCode: errorCode(error) });
    return { error: copyFor(error) };
  }
  redirect(`/docente/horario/${d.sectionId}?editar=1`);
}

export async function publishAction(
  _prev: TimetableState,
  form: FormData,
): Promise<TimetableState> {
  const actor = await requireStaff(["coordinator"]);
  const now = (await requestClock()).now();
  const parsed = z
    .object({ id: z.uuid(), startsOn: day })
    .safeParse({ id: form.get("id"), startsOn: form.get("startsOn") });
  if (!parsed.success) return { error: "Elija desde qué día rige." };
  if (parsed.data.startsOn < limaDateKey(now)) return { error: "Elija hoy o un día que venga." };
  try {
    await publishTimetable(actor, parsed.data.id, parsed.data.startsOn, now);
  } catch (error) {
    log.warn("timetables.publish_failed", { errorCode: errorCode(error) });
    return { error: copyFor(error) };
  }
  refresh();
  return {};
}
