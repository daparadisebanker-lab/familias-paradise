"use server";

import { refresh } from "next/cache";

import { addSectionEvent, sectionEventInput } from "@/lib/academics/events";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatShortDate, limaDateKey } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

export type NoticeState =
  { status: "idle" } | { status: "saved"; message: string } | { status: "error"; error: string };

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v : null;
};

/**
 * «Publicar para la sección»: a date or a notice that reaches the families of one section.
 * The source line names who wrote it and when («Registrado por … · 27 may»). The database
 * accepts only the teacher's own sections and the kinds a teacher may add.
 */
export async function addNoticeAction(_prev: NoticeState, form: FormData): Promise<NoticeState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const parsed = sectionEventInput.safeParse({
    sectionId: form.get("sectionId"),
    kind: form.get("kind"),
    title: form.get("title") ?? "",
    body: text(form, "body"),
    startsOn: form.get("startsOn"),
    endsOn: text(form, "endsOn"),
    time: text(form, "time"),
  });
  if (!parsed.success)
    return { status: "error", error: parsed.error.issues[0]?.message ?? "Revise el formulario." };
  if (parsed.data.startsOn < limaDateKey(now))
    return { status: "error", error: "Elija hoy o un día que venga." };
  try {
    await addSectionEvent(
      actor,
      parsed.data,
      now,
      (name) => `Registrado por ${name} · ${formatShortDate(limaDateKey(now))}`,
    );
  } catch (error) {
    log.warn("school_events.add_failed", { errorCode: errorCode(error) });
    return { status: "error", error: "No pudimos publicarlo. Intente de nuevo." };
  }
  refresh();
  return { status: "saved", message: "Publicado. Las familias de la sección ya lo ven." };
}
