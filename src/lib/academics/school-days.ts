/**
 * School days from the calendar the app already holds (public.weeks): Monday to Friday of
 * a school week; a holiday week has none. Pure helpers, unit tested.
 */
import { addDays } from "@/lib/format";

export type WeekRow = {
  number: number;
  starts_on: string;
  ends_on: string;
  is_holiday: boolean;
};

/** ISO weekday of a "YYYY-MM-DD": Monday 1 … Sunday 7. */
export function isoWeekday(day: string): number {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** The school week a day falls in, if any. */
export function weekOf(weeks: readonly WeekRow[], day: string): WeekRow | null {
  return weeks.find((w) => day >= w.starts_on && day <= w.ends_on) ?? null;
}

export type DayKind = "clase" | "fin_de_semana" | "feriado" | "sin_clases";

/** What a calendar day is for the school. */
export function dayKind(weeks: readonly WeekRow[], day: string): DayKind {
  if (isoWeekday(day) > 5) return "fin_de_semana";
  const w = weekOf(weeks, day);
  if (!w) return "sin_clases";
  return w.is_holiday ? "feriado" : "clase";
}

/** Every calendar day of a month ("2027-05"), as "YYYY-MM-DD". */
export function monthDays(month: string): string[] {
  const first = `${month}-01`;
  const out: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) out.push(d);
  return out;
}

/** "2027-05" → "2027-04". */
export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** "2027-05" → "2027-06". */
export function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** True for a well-formed "YYYY-MM". */
export function isMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
