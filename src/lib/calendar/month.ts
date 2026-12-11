import { addDays, formatLongDate, limaParts } from "@/lib/format";

import { EVENT_KINDS, type CalendarEvent } from "./types";

/**
 * Month layout for the calendar (Monday first, es-PE, America/Lima). Days are plain
 * "YYYY-MM-DD" calendar days, never instants: a day is the same day everywhere. Pure: safe
 * in client components and unit tested (tests/calendar).
 */

const MONTH_KEY = /^(\d{4})-(\d{2})$/;
const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTHS_LONG = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

/** Column headers, Monday first: the letter shown and the name said. */
export const WEEKDAY_HEADERS = [
  { short: "L", long: "lunes" },
  { short: "M", long: "martes" },
  { short: "M", long: "miércoles" },
  { short: "J", long: "jueves" },
  { short: "V", long: "viernes" },
  { short: "S", long: "sábado" },
  { short: "D", long: "domingo" },
] as const;

function parseMonth(month: string): [number, number] {
  const m = MONTH_KEY.exec(month);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) {
    throw new RangeError(`Expected YYYY-MM, got ${month}`);
  }
  return [Number(m[1]), Number(m[2])];
}

function assertDay(day: string): void {
  if (!DAY_KEY.test(day)) throw new RangeError(`Expected YYYY-MM-DD, got ${day}`);
}

/** "2027-05-27" → "2027-05". */
export function monthOf(day: string): string {
  assertDay(day);
  return day.slice(0, 7);
}

/** Whole months later (or earlier, with a negative n): addMonths("2027-12", 1) = "2028-01". */
export function addMonths(month: string, n: number): string {
  const [y, m] = parseMonth(month);
  const index = y * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Days in a month, leap years included. */
export function daysInMonth(month: string): number {
  const [y, m] = parseMonth(month);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** ISO weekday of a day: Monday = 1 … Sunday = 7. */
export function isoWeekday(day: string): number {
  const w = limaParts(day).weekday;
  return w === 0 ? 7 : w;
}

/** "mayo de 2027" (capitalise for a headline). */
export function monthLabel(month: string): string {
  const [y, m] = parseMonth(month);
  return `${MONTHS_LONG[m - 1]} de ${y}`;
}

/** Just the month's name: "mayo". */
export function monthName(month: string): string {
  return MONTHS_LONG[parseMonth(month)[1] - 1]!;
}

/** "jueves 27 de mayo de 2027": what a screen reader says for a day. */
export function longDayLabel(day: string): string {
  return `${formatLongDate(day)} de ${day.slice(0, 4)}`;
}

/** The last day of an event (its own date when it is a single day). */
export function lastDay(event: Pick<CalendarEvent, "date" | "end">): string {
  return event.end && event.end > event.date ? event.end : event.date;
}

/** True when the event falls on (or spans) that day. */
export function occursOn(event: Pick<CalendarEvent, "date" | "end">, day: string): boolean {
  return event.date <= day && day <= lastDay(event);
}

/** True when the event touches the month at all (a range from 28 abr to 3 may is in both). */
export function inMonth(event: Pick<CalendarEvent, "date" | "end">, month: string): boolean {
  const first = `${month}-01`;
  const last = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  return event.date <= last && lastDay(event) >= first;
}

/** Reading order: by day, then time (untimed first), then kind (legend order), then title. */
export function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const ta = a.time ?? "";
  const tb = b.time ?? "";
  if (ta !== tb) return ta < tb ? -1 : 1;
  const ka = EVENT_KINDS.indexOf(a.kind);
  const kb = EVENT_KINDS.indexOf(b.kind);
  if (ka !== kb) return ka - kb;
  return a.title.localeCompare(b.title, "es-PE");
}

export interface DayCell {
  /** "YYYY-MM-DD". */
  date: string;
  /** Day of the month. */
  day: number;
  /** Monday = 1 … Sunday = 7. */
  weekday: number;
  /** False for the padding days of the previous and next month (drawn empty). */
  inMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  /** Events on this day, in reading order. Empty for padding days. */
  events: CalendarEvent[];
}

export interface MonthLayout {
  /** "YYYY-MM". */
  month: string;
  /** "mayo de 2027". */
  label: string;
  /** Rows of seven days, Monday first: four to six rows. */
  weeks: DayCell[][];
  /** Every event that touches the month, in reading order (the text list of the month). */
  events: CalendarEvent[];
}

/**
 * The month as rows of seven days, Monday first, padded with the days of the neighbouring
 * months so that every row is whole. `today` is a Lima day ("YYYY-MM-DD") or null.
 */
export function monthLayout(
  month: string,
  events: readonly CalendarEvent[],
  today: string | null,
): MonthLayout {
  const length = daysInMonth(month);
  const first = `${month}-01`;
  const last = `${month}-${String(length).padStart(2, "0")}`;
  const start = addDays(first, 1 - isoWeekday(first));
  const end = addDays(last, 7 - isoWeekday(last));
  const inThisMonth = events.filter((e) => inMonth(e, month)).sort(compareEvents);

  const weeks: DayCell[][] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const weekday = isoWeekday(day);
    if (weekday === 1) weeks.push([]);
    const within = day >= first && day <= last;
    weeks.at(-1)!.push({
      date: day,
      day: Number(day.slice(8)),
      weekday,
      inMonth: within,
      isToday: day === today,
      isWeekend: weekday >= 6,
      events: within ? inThisMonth.filter((e) => occursOn(e, day)) : [],
    });
  }
  return { month, label: monthLabel(month), weeks, events: inThisMonth };
}

/** Keyboard moves inside the month grid (WAI-ARIA grid and date-picker patterns). */
export type DayStep =
  | "prev-day"
  | "next-day"
  | "prev-week"
  | "next-week"
  | "week-start"
  | "week-end"
  | "prev-month"
  | "next-month";

/** Map a key to a move: arrows, Home/End, PageUp/PageDown. Null for any other key. */
export function stepForKey(key: string): DayStep | null {
  switch (key) {
    case "ArrowLeft":
      return "prev-day";
    case "ArrowRight":
      return "next-day";
    case "ArrowUp":
      return "prev-week";
    case "ArrowDown":
      return "next-week";
    case "Home":
      return "week-start";
    case "End":
      return "week-end";
    case "PageUp":
      return "prev-month";
    case "PageDown":
      return "next-month";
    default:
      return null;
  }
}

/**
 * The day a keyboard move lands on. Moving by a month keeps the day of the month where it
 * exists and otherwise takes the month's last day (31 ene → 28 feb).
 */
export function stepDay(day: string, step: DayStep): string {
  assertDay(day);
  switch (step) {
    case "prev-day":
      return addDays(day, -1);
    case "next-day":
      return addDays(day, 1);
    case "prev-week":
      return addDays(day, -7);
    case "next-week":
      return addDays(day, 7);
    case "week-start":
      return addDays(day, 1 - isoWeekday(day));
    case "week-end":
      return addDays(day, 7 - isoWeekday(day));
    case "prev-month":
    case "next-month": {
      const target = addMonths(monthOf(day), step === "prev-month" ? -1 : 1);
      const d = Math.min(Number(day.slice(8)), daysInMonth(target));
      return `${target}-${String(d).padStart(2, "0")}`;
    }
  }
}

/** Keep a day within [min, max] (either may be null). */
export function clampDay(day: string, min: string | null, max: string | null): string {
  if (min && day < min) return min;
  if (max && day > max) return max;
  return day;
}
