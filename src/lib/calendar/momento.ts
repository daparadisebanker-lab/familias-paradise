import { addDays, limaDateKey, limaInstant, limaParts, NBSP } from "@/lib/format";

import type { CalendarEvent } from "./types";

/**
 * When the Momento of the week arrives. The app's own rule, the same one the delivery code
 * keeps: each school week has a `send_at` (public.weeks), created on the week's Friday at
 * 4:00 p. m. Lima (`createSchoolYear` in src/lib/admin/calendar.ts, the seed's `sendAt`), and
 * a holiday week has no cycle. `nextMomento` is `nextArrival` (src/lib/family/week.ts) on a
 * narrower type; tests/calendar holds the two to the same answers. `now` always comes from
 * the request clock, so the demo clock (FAMILIAS_DEMO_NOW, time travel) moves it too.
 */

/** The default delivery time: Friday, 4:00 p. m., Lima. */
export const MOMENTO_DELIVERY = { weekday: 5, hour: 16, minute: 0 } as const;

/** The fields of a week row this needs. `WeekInfo` (family) fits as it is. */
export interface MomentoWeek {
  number?: number;
  starts_on: string;
  ends_on: string;
  send_at: Date | string;
  is_holiday: boolean;
  holiday_label?: string | null;
}

const instant = (d: Date | string) => (d instanceof Date ? d : new Date(d));

/** The first delivery strictly after `now` among the school's weeks; null when none is left. */
export function nextMomento(weeks: readonly MomentoWeek[], now: Date): Date | null {
  const t = now.getTime();
  let best: Date | null = null;
  for (const w of weeks) {
    if (w.is_holiday) continue;
    const at = instant(w.send_at);
    if (at.getTime() > t && (!best || at.getTime() < best.getTime())) best = at;
  }
  return best;
}

/**
 * The rule without a calendar: the first Friday at 4:00 p. m. (Lima) strictly after `now`.
 * At 4:00 p. m. sharp on a Friday that delivery has happened, so the answer is a week later.
 * `skip` holds Friday days ("YYYY-MM-DD") with no cycle.
 */
export function nextFridayDelivery(now: Date, skip: ReadonlySet<string> = new Set()): Date {
  const p = limaParts(now);
  let day = addDays(limaDateKey(now), (MOMENTO_DELIVERY.weekday - p.weekday + 7) % 7);
  for (let guard = 0; guard < 60; guard += 1) {
    const at = limaInstant(day, MOMENTO_DELIVERY.hour, MOMENTO_DELIVERY.minute);
    if (at.getTime() > now.getTime() && !skip.has(day)) return at;
    day = addDays(day, 7);
  }
  throw new RangeError("No Friday delivery in the next 60 weeks");
}

/**
 * The next Momento for a screen: from the school's weeks when the year has them (null once
 * the year's last one has gone), from the Friday rule when there are no weeks at all.
 */
export function nextMomentoDate(
  weeks: readonly MomentoWeek[],
  now: Date,
): { at: Date; from: "semanas" | "regla" } | null {
  if (weeks.length === 0) return { at: nextFridayDelivery(now), from: "regla" };
  const at = nextMomento(weeks, now);
  return at ? { at, from: "semanas" } : null;
}

/** "16:00" for an instant, Lima wall clock. */
export function limaClock(at: Date): string {
  const p = limaParts(at);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/**
 * The weeks as calendar dates: a Momento on each delivery day, and a notice on the Friday of
 * a week without one. Source: the app's weekly calendar.
 */
export function momentoEvents(weeks: readonly MomentoWeek[]): CalendarEvent[] {
  return weeks.map((w): CalendarEvent => {
    const week = w.number ? `Sem${NBSP}${w.number}` : null;
    if (w.is_holiday) {
      const why = w.holiday_label?.trim();
      return {
        id: `semana-sin-momento:${w.ends_on}`,
        date: w.ends_on,
        kind: "aviso",
        title: why ? `Semana sin Momento: ${why.toLocaleLowerCase("es-PE")}` : "Semana sin Momento",
        audience: { scope: "all" },
        source: { kind: "app", origin: "semanas" },
      };
    }
    const at = instant(w.send_at);
    return {
      id: `momento:${limaDateKey(at)}`,
      date: limaDateKey(at),
      time: limaClock(at),
      kind: "momento",
      title: week ? `Momento de la semana · ${week}` : "Momento de la semana",
      audience: { scope: "all" },
      source: { kind: "app", origin: "semanas" },
    };
  });
}
