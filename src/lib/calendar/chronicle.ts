import { upcoming } from "./events";
import type { CalendarEvent } from "./types";

/**
 * «Lo que pasó» (SIEWEB_REGISTER SW-05): the year behind, as one scroll. An entry is a record
 * the reader could already open elsewhere (a Momento that arrived, a date that passed, an
 * announcement); nothing is written for this list. Pure and client-safe.
 */
export interface ChronicleEntry {
  id: string;
  /** «2027-05-21». */
  date: string;
  end?: string;
  /** What it is, in the reader's words («Momento de Valentina»). */
  kind: string;
  title: string;
  body?: string;
  href?: string;
  /** Said by a person: drawn in the human voice. */
  voice?: boolean;
  source?: string;
}

export interface ChronicleMonth {
  /** «2027-05». */
  month: string;
  entries: ChronicleEntry[];
}

/** The dates that are over at `now`: exactly the ones «Lo que viene» no longer shows. */
export function passed(events: readonly CalendarEvent[], now: Date): CalendarEvent[] {
  const ahead = new Set(upcoming(events, now, events.length).map((e) => e.id));
  return events.filter((e) => !ahead.has(e.id));
}

/** By month, the newest first. */
export function byMonth(entries: readonly ChronicleEntry[]): ChronicleMonth[] {
  const out: ChronicleMonth[] = [];
  for (const e of [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
  )) {
    const month = e.date.slice(0, 7);
    const last = out.at(-1);
    if (last?.month === month) last.entries.push(e);
    else out.push({ month, entries: [e] });
  }
  return out;
}
