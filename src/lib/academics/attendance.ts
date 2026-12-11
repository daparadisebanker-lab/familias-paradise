import "server-only";

import { z } from "zod";

import { withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";

import { dayKind, monthDays, type DayKind, type WeekRow } from "./school-days";

/** Attendance values, as stored (migration 0021). */
export const ATTENDANCE_STATUSES = ["presente", "tardanza", "falta_justificada", "falta"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** How the interface names each value. */
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  presente: "Presente",
  tardanza: "Tardanza",
  falta_justificada: "Falta justificada",
  falta: "Falta",
};

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * The teacher's attendance for one section and one day: everyone present unless named in
 * `exceptions`. Validated at the edge (server action) and again here.
 */
export const attendanceInput = z.object({
  sectionId: z.uuid(),
  day: isoDay,
  exceptions: z.record(z.uuid(), z.enum(ATTENDANCE_STATUSES)),
});
export type AttendanceInput = z.infer<typeof attendanceInput>;

export interface StaffSection {
  id: string;
  name: string;
  stage: Stage;
  gradeLabel: string;
  tutor: boolean;
}

/** The sections where the staff member works (tutor, assigned teacher, delegate). */
export async function mySections(actor: Actor): Promise<StaffSection[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{
      id: string;
      name: string;
      stage: Stage;
      grade_label: string;
      tutor: boolean;
    }>(
      `select s.id, s.name, s.stage, s.grade_label, s.tutor_staff_id = auth.uid() as tutor
         from public.sections s where s.id in (select app.my_section_ids())
        order by (s.tutor_staff_id = auth.uid()) desc, s.name`,
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      stage: r.stage,
      gradeLabel: r.grade_label,
      tutor: r.tutor,
    }));
  });
}

export interface SectionDayRow {
  studentId: string;
  firstName: string;
  lastName: string;
  status: AttendanceStatus | null;
  recordedAt: Date | null;
  recordedBy: string | null;
}

export interface SectionDay {
  day: string;
  kind: DayKind;
  students: SectionDayRow[];
  /** When the day was last recorded, by whom (null: not yet). */
  lastRecorded: { at: Date; by: string | null } | null;
}

async function weeksAround(tx: Tx, from: string, to: string): Promise<WeekRow[]> {
  return tx.query<WeekRow>(
    `select number, starts_on::text as starts_on, ends_on::text as ends_on, is_holiday
       from public.weeks where ends_on >= $1::date and starts_on <= $2::date order by starts_on`,
    [from, to],
  );
}

/** One section's attendance for one day, as the staff member may read it. */
export async function loadSectionDay(
  actor: Actor,
  sectionId: string,
  day: string,
): Promise<SectionDay | null> {
  return withActor(actor, async (tx) => {
    const own = await tx.maybeOne<{ ok: boolean }>(
      "select true as ok where $1::uuid in (select app.my_section_ids())",
      [sectionId],
    );
    if (!own) return null;
    const kind = dayKind(await weeksAround(tx, day, day), day);
    const rows = await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      status: AttendanceStatus | null;
      recorded_at: Date | string | null;
      recorded_by: string | null;
    }>(
      `select st.id, st.first_name, st.last_name, a.status, a.recorded_at, sf.display_name as recorded_by
         from public.students st
         left join public.attendance a on a.student_id = st.id and a.day = $2::date
         left join public.staff sf on sf.id = a.recorded_by
        where st.section_id = $1 and st.active
        order by st.first_name, st.last_name`,
      [sectionId, day],
    );
    const students = rows.map((r) => ({
      studentId: r.id,
      firstName: r.first_name,
      lastName: r.last_name,
      status: r.status,
      recordedAt: r.recorded_at ? new Date(r.recorded_at) : null,
      recordedBy: r.recorded_by,
    }));
    const latest = students
      .filter((s) => s.recordedAt)
      .sort((a, b) => b.recordedAt!.getTime() - a.recordedAt!.getTime())[0];
    return {
      day,
      kind,
      students,
      lastRecorded: latest ? { at: latest.recordedAt!, by: latest.recordedBy } : null,
    };
  });
}

/**
 * Record a section's attendance for a day in one statement: every active student of the
 * section, present unless named. A value that did not change is not rewritten (so the
 * change feed and the record stay quiet). Audited with counts only.
 */
export async function markSectionAttendance(
  actor: Actor,
  input: AttendanceInput,
  now: Date,
): Promise<{ students: number; changed: number; absent: number }> {
  const data = attendanceInput.parse(input);
  return withActor(actor, async (tx) => {
    const students = await tx.query<{ id: string }>(
      "select st.id from public.students st where st.section_id = $1 and st.active",
      [data.sectionId],
    );
    if (students.length === 0) throw new Error("not_found: section");
    const unknown = Object.keys(data.exceptions).filter((id) => !students.some((s) => s.id === id));
    if (unknown.length > 0) throw new Error("attendance_student_not_in_section");
    const rows = students.map((s) => ({
      student_id: s.id,
      status: data.exceptions[s.id] ?? "presente",
    }));
    const changed = await tx.query<{ id: string }>(
      `insert into public.attendance (student_id, day, status, recorded_by, recorded_at)
       select r.student_id, $2::date, r.status, auth.uid(), $3::timestamptz
         from jsonb_to_recordset($1::jsonb) as r(student_id uuid, status text)
       on conflict (student_id, day) do update
         set status = excluded.status, recorded_by = excluded.recorded_by,
             recorded_at = excluded.recorded_at
         where public.attendance.status is distinct from excluded.status
       returning id`,
      [JSON.stringify(rows), data.day, now.toISOString()],
    );
    const absent = rows.filter((r) => r.status !== "presente").length;
    await tx.query("select app.audit($1, 'sections', $2, $3::jsonb)", [
      "attendance.marked",
      data.sectionId,
      JSON.stringify({ day: data.day, students: rows.length, changed: changed.length, absent }),
    ]);
    return { students: rows.length, changed: changed.length, absent };
  });
}

export type MonthMark = AttendanceStatus | "sin_registro" | "por_venir" | DayKind;

export interface MonthDay {
  day: string;
  weekday: number;
  mark: MonthMark;
  /** Who recorded it and when, for a recorded day. */
  recordedBy: string | null;
  recordedAt: Date | null;
}

export interface AttendanceMonth {
  studentId: string;
  firstName: string;
  stage: Stage;
  month: string;
  /** Monday-to-Friday days of the month (weekends left out). */
  days: MonthDay[];
  counts: Record<AttendanceStatus, number> & { sin_registro: number };
  /** Months of the school year that have at least one school day up to today. */
  months: string[];
  lastRecorded: { at: Date; by: string | null } | null;
}

/**
 * A student's attendance for one month, read as the actor (family, the student, or staff
 * of the section: RLS decides). Null when the actor may not read the student.
 */
export async function loadAttendanceMonth(
  actor: Actor,
  studentId: string,
  month: string,
  today: string,
): Promise<AttendanceMonth | null> {
  return withActor(actor, async (tx) => {
    const student = await tx.maybeOne<{ first_name: string; stage: Stage }>(
      `select st.first_name, s.stage from public.students st
         join public.sections s on s.id = st.section_id where st.id = $1`,
      [studentId],
    );
    if (!student) return null;
    const days = monthDays(month);
    const first = days[0]!;
    const last = days.at(-1)!;
    const weeks = await weeksAround(tx, first, last);
    const records = await tx.query<{
      day: string;
      status: AttendanceStatus;
      recorded_at: Date | string;
      recorded_by: string | null;
    }>(
      `select a.day::text as day, a.status, a.recorded_at, sf.display_name as recorded_by
         from public.attendance a left join public.staff sf on sf.id = a.recorded_by
        where a.student_id = $1 and a.day between $2::date and $3::date`,
      [studentId, first, last],
    );
    const byDay = new Map(records.map((r) => [r.day, r]));
    const yearWeeks = await tx.query<{ starts_on: string }>(
      `select starts_on::text as starts_on from public.weeks
        where school_year = (select school_year from public.weeks
                              where $1::date between starts_on and ends_on limit 1)
          and starts_on <= $1::date and not is_holiday order by starts_on`,
      [today],
    );
    const months = [...new Set(yearWeeks.map((w) => w.starts_on.slice(0, 7)))];
    return { ...summariseMonth(studentId, student, month, days, weeks, byDay, today), months };
  });
}

/** Pure part of loadAttendanceMonth (unit tested). */
export function summariseMonth(
  studentId: string,
  student: { first_name: string; stage: Stage },
  month: string,
  days: readonly string[],
  weeks: readonly WeekRow[],
  byDay: ReadonlyMap<
    string,
    { status: AttendanceStatus; recorded_at: Date | string; recorded_by: string | null }
  >,
  today: string,
): Omit<AttendanceMonth, "months"> {
  const counts = { presente: 0, tardanza: 0, falta_justificada: 0, falta: 0, sin_registro: 0 };
  let lastRecorded: AttendanceMonth["lastRecorded"] = null;
  const out: MonthDay[] = [];
  for (const day of days) {
    const kind = dayKind(weeks, day);
    if (kind === "fin_de_semana") continue;
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    const rec = byDay.get(day);
    let mark: MonthMark;
    if (rec) mark = rec.status;
    else if (kind !== "clase") mark = kind;
    else if (day >= today) mark = "por_venir";
    else mark = "sin_registro";
    if (rec) {
      counts[rec.status] += 1;
      const at = new Date(rec.recorded_at);
      if (!lastRecorded || at > lastRecorded.at) lastRecorded = { at, by: rec.recorded_by };
    } else if (mark === "sin_registro") counts.sin_registro += 1;
    out.push({
      day,
      weekday,
      mark,
      recordedBy: rec?.recorded_by ?? null,
      recordedAt: rec ? new Date(rec.recorded_at) : null,
    });
  }
  return {
    studentId,
    firstName: student.first_name,
    stage: student.stage,
    month,
    days: out,
    counts,
    lastRecorded,
  };
}
