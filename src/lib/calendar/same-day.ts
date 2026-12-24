import { occursOn } from "./month";
import type { CalendarEvent } from "./types";

/**
 * The days that start something while something else happens, so a teacher sees it before
 * choosing a date. The weekly Momento is every Friday and never counts.
 */
export function sameDay(
  events: readonly CalendarEvent[],
): { date: string; events: CalendarEvent[] }[] {
  const dated = events.filter((e) => e.kind !== "momento");
  return [...new Set(dated.map((e) => e.date))]
    .sort()
    .map((date) => ({ date, events: dated.filter((e) => occursOn(e, date)) }))
    .filter((d) => d.events.length > 1);
}
