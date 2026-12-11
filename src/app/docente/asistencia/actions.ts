"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { ATTENDANCE_STATUSES, markSectionAttendance } from "@/lib/academics/attendance";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { limaDateKey, numberWord } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

export type AttendanceState =
  { status: "idle" } | { status: "saved"; message: string } | { status: "error"; error: string };

const status = z.enum(ATTENDANCE_STATUSES);

/**
 * «Guardar asistencia de hoy». The form sends one radio per student (`a:<id>`), present
 * unless the teacher tapped another mark; only the exceptions travel to the write path,
 * which records everyone of the section for today (the request clock's Lima day; a teacher
 * cannot write another day from here). Re-checks the staff actor; the database checks the
 * section, the day and the student.
 */
export async function markAttendanceAction(
  _prev: AttendanceState,
  form: FormData,
): Promise<AttendanceState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const sectionId = z.uuid().safeParse(form.get("sectionId"));
  if (!sectionId.success) return { status: "error", error: "Elija una sección." };
  const exceptions: Record<string, (typeof ATTENDANCE_STATUSES)[number]> = {};
  for (const [key, value] of form.entries()) {
    if (!key.startsWith("a:")) continue;
    const id = z.uuid().safeParse(key.slice(2));
    const mark = status.safeParse(value);
    if (!id.success || !mark.success) return { status: "error", error: "Revise las marcas." };
    if (mark.data !== "presente") exceptions[id.data] = mark.data;
  }
  try {
    const done = await markSectionAttendance(
      actor,
      { sectionId: sectionId.data, day: limaDateKey(now), exceptions },
      now,
    );
    refresh();
    const absent =
      done.absent === 0
        ? "Todos presentes."
        : done.absent === 1
          ? "Una novedad."
          : `${numberWord(done.absent, true)} novedades.`;
    return { status: "saved", message: `Asistencia guardada · ${absent}` };
  } catch (error) {
    const code = errorCode(error);
    log.warn("attendance.mark_failed", { errorCode: code });
    if (code === "attendance_not_school_day" || code === "attendance_holiday_week")
      return { status: "error", error: "Hoy no es día de clases." };
    return { status: "error", error: "No pudimos guardar la asistencia. Intente de nuevo." };
  }
}
