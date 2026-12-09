import { z } from "zod";

import { withActor } from "@/lib/db";
import { addDays, limaDateKey, limaInstant, limaParts } from "@/lib/format";

import type { StaffActor } from "./actor";

/**
 * The weeks calendar (E1-09) and the new school year (E1-10). Times are entered and shown
 * as Lima wall-clock times; the database stores instants.
 */

export interface WeekRow {
  id: string;
  number: number;
  startsOn: string;
  endsOn: string;
  captureClosesAt: Date;
  sendAt: Date;
  isHoliday: boolean;
  holidayLabel: string | null;
}

export async function listWeeks(actor: StaffActor, schoolYear: number): Promise<WeekRow[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<{
        id: string;
        number: number;
        starts_on: string;
        ends_on: string;
        capture_closes_at: Date;
        send_at: Date;
        is_holiday: boolean;
        holiday_label: string | null;
      }>(
        `select id, number, starts_on, ends_on, capture_closes_at, send_at, is_holiday, holiday_label
           from public.weeks where school_year = $1 order by number`,
        [schoolYear],
      )
    ).map((w) => ({
      id: w.id,
      number: w.number,
      startsOn: w.starts_on,
      endsOn: w.ends_on,
      captureClosesAt: w.capture_closes_at,
      sendAt: w.send_at,
      isHoliday: w.is_holiday,
      holidayLabel: w.holiday_label,
    })),
  );
}

export async function listSchoolYears(actor: StaffActor): Promise<number[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<{ y: number }>(
        `select distinct y from (select school_year as y from public.weeks
                                 union select school_year from public.sections) t order by y`,
      )
    ).map((r) => r.y),
  );
}

/** "2027-05-21T16:00" (datetime-local, Lima) → instant. */
export function limaLocalToInstant(local: string): Date {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) throw new RangeError("Expected YYYY-MM-DDTHH:MM");
  return limaInstant(m[1]!, Number(m[2]), Number(m[3]));
}

/** Instant → "2027-05-21T16:00" in Lima, for datetime-local inputs. */
export function instantToLimaLocal(at: Date): string {
  const p = limaParts(at);
  return `${limaDateKey(at)}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Fecha y hora incompletas.");

export const weekUpdateSchema = z
  .object({
    weekId: z.uuid(),
    captureClosesAt: localDateTime,
    sendAt: localDateTime,
    isHoliday: z.boolean(),
    holidayLabel: z.string().trim().max(60).optional(),
  })
  .refine((v) => v.sendAt > v.captureClosesAt, {
    message: "El envío debe ser después del cierre de la captura.",
    path: ["sendAt"],
  })
  .refine((v) => !v.isHoliday || (v.holidayLabel && v.holidayLabel.length >= 3), {
    message: "Escriba el nombre del feriado o de la pausa.",
    path: ["holidayLabel"],
  });

export async function updateWeek(actor: StaffActor, input: z.input<typeof weekUpdateSchema>) {
  const v = weekUpdateSchema.parse(input);
  await withActor(actor, (tx) =>
    tx.query(
      `update public.weeks set capture_closes_at = $2, send_at = $3, is_holiday = $4, holiday_label = $5
        where id = $1`,
      [
        v.weekId,
        limaLocalToInstant(v.captureClosesAt),
        limaLocalToInstant(v.sendAt),
        v.isHoliday,
        v.isHoliday ? v.holidayLabel : null,
      ],
    ),
  );
}

export const newYearSchema = z.object({
  schoolYear: z.coerce.number().int().min(2026).max(2100),
  firstMonday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use una fecha AAAA-MM-DD."),
  weeks: z.coerce.number().int().min(1).max(53),
  /** Lima wall-clock times on the Friday of each week. */
  captureCloses: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .default("15:00"),
  send: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .default("16:00"),
  /** End the previous year's teacher assignments. */
  endPreviousAssignments: z.boolean().default(true),
});

export class CalendarError extends Error {
  constructor(readonly code: "year_exists" | "not_monday" | "times_order") {
    super(`${code}: calendar refused`);
    this.name = "CalendarError";
  }
}

/**
 * New school year (E1-10): create the weeks (Monday to Friday; capture closes and windows
 * are sent on Friday at the given Lima times) and, optionally, end last year's teacher
 * assignments. Students move to the new year's sections through the roster import (the
 * school's export is the record of who is in which section, D-01). Refuses if the year
 * already has weeks, so it cannot run twice.
 */
export async function createSchoolYear(
  actor: StaffActor,
  input: z.input<typeof newYearSchema>,
  now: Date,
): Promise<{ weeks: number; endedAssignments: number }> {
  const v = newYearSchema.parse(input);
  if (limaParts(v.firstMonday).weekday !== 1) throw new CalendarError("not_monday");
  if (v.send <= v.captureCloses) throw new CalendarError("times_order");
  const [ch, cm] = v.captureCloses.split(":").map(Number) as [number, number];
  const [sh, sm] = v.send.split(":").map(Number) as [number, number];
  return withActor(actor, async (tx) => {
    const exists = await tx.maybeOne("select 1 from public.weeks where school_year = $1 limit 1", [
      v.schoolYear,
    ]);
    if (exists) throw new CalendarError("year_exists");
    for (let n = 1; n <= v.weeks; n += 1) {
      const monday = addDays(v.firstMonday, 7 * (n - 1));
      const friday = addDays(monday, 4);
      await tx.query(
        `insert into public.weeks (school_year, number, starts_on, ends_on, capture_closes_at, send_at)
         values ($1, $2, $3, $4, $5, $6)`,
        [v.schoolYear, n, monday, friday, limaInstant(friday, ch, cm), limaInstant(friday, sh, sm)],
      );
    }
    let ended = 0;
    if (v.endPreviousAssignments) {
      const rows = await tx.query(
        `update public.staff_sections ss set ended_at = $2
           from public.sections s
          where s.id = ss.section_id and s.school_year < $1 and ss.ended_at is null
          returning ss.staff_id`,
        [v.schoolYear, now],
      );
      ended = rows.length;
    }
    return { weeks: v.weeks, endedAssignments: ended };
  });
}
