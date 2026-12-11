import { formatShortDate, formatTime, limaDateKey, limaInstant } from "@/lib/format";

import { compareEvents, lastDay } from "./month";
import {
  EVENT_KINDS,
  FAMILY_DOCUMENT_SOURCE,
  FAMILY_SCHOOL_SOURCE,
  SOURCE_DOCUMENTS,
  type Audience,
  type CalendarEvent,
  type CalendarViewer,
  type EventSource,
  type SourceAudience,
} from "./types";

/**
 * Merging the calendar's sources, filtering by who is reading, what comes next, and the
 * source line every rendered date carries. Pure: safe in client components.
 */

/**
 * One list from several sources (the document files, the app's weeks, what the school
 * registered). The same id twice keeps the first source given, so pass them from the most
 * authoritative down. Events with an unknown kind or a malformed day are dropped rather than
 * drawn wrong. Sorted in reading order.
 */
export function mergeSources(...sources: readonly (readonly CalendarEvent[])[]): CalendarEvent[] {
  const seen = new Map<string, CalendarEvent>();
  for (const list of sources) {
    for (const e of list) {
      if (seen.has(e.id)) continue;
      if (!(EVENT_KINDS as readonly string[]).includes(e.kind)) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) continue;
      if (e.end !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(e.end)) continue;
      seen.set(e.id, e);
    }
  }
  return [...seen.values()].sort(compareEvents);
}

/**
 * The grade number of a section name as families read it: «4.º B» → 4, «Sala de 4 años» → 4.
 * Null when the name carries no number.
 */
export function gradeOfSection(name: string): number | null {
  const m = /(\d+)\s*(?:\.º|º|años?)/.exec(name) ?? /^(\d+)/.exec(name.trim());
  return m ? Number(m[1]) : null;
}

/** True when a date's audience includes the viewer. */
export function isFor(audience: Audience, viewer: CalendarViewer): boolean {
  switch (audience.scope) {
    case "all":
      return true;
    case "stage":
      return audience.stages.includes(viewer.stage);
    case "grade": {
      if (audience.stage !== viewer.stage) return false;
      const grade =
        viewer.grade ?? (viewer.sectionName ? gradeOfSection(viewer.sectionName) : null);
      return grade !== null && audience.grades.includes(grade);
    }
    case "section":
      return audience.sections.some(
        (s) => (viewer.sectionId && s === viewer.sectionId) || s === viewer.sectionName,
      );
  }
}

/**
 * The dates one family should see for one child. With several children, call it per child
 * and merge: a family never sees a date because of a section that is not their child's.
 */
export function forViewer(
  events: readonly CalendarEvent[],
  viewer: CalendarViewer,
): CalendarEvent[] {
  return events.filter((e) => isFor(e.audience, viewer));
}

/** The instant an event starts in Lima (its time, or the start of its day). */
export function eventStart(e: Pick<CalendarEvent, "date" | "time">): Date {
  const [h, m] = (e.time ?? "00:00").split(":").map(Number) as [number, number];
  return limaInstant(e.date, h, m);
}

/**
 * What comes next: events not over yet at `now`, in reading order, at most `limit`. A dated
 * event without a time counts until its day ends; a range until its last day ends; a timed
 * event until its time has passed (a Momento at 4:00 p. m. drops at 4:00 p. m.).
 */
export function upcoming(
  events: readonly CalendarEvent[],
  now: Date,
  limit = 4,
  kinds?: readonly CalendarEvent["kind"][],
): CalendarEvent[] {
  const today = limaDateKey(now);
  return events
    .filter((e) => !kinds || kinds.includes(e.kind))
    .filter((e) => {
      if (e.time && !e.end) return eventStart(e).getTime() > now.getTime();
      return lastDay(e) >= today;
    })
    .sort(compareEvents)
    .slice(0, Math.max(0, limit));
}

/**
 * The source line under a date, for who is reading (`SourceAudience`, required so that every
 * screen decides). A school document: families read «Fuente: calendario del colegio 2026»,
 * staff «Fuente: Plan Anual de Trabajo 2026, p. 12» (owner's decision 2: families never read
 * the names of the internal documents; the document and page stay in the data). The rest is
 * the same for both: «Fuente: Decreto Legislativo N.° 713, art. 6» · «Fuente: calendario
 * semanal de Familias Paradise» · «Registrado por la tutoría el vie 21 may» · «Fecha de
 * ejemplo».
 */
export function sourceLine(source: EventSource, audience: SourceAudience): string {
  switch (source.kind) {
    case "document":
      if (audience === "familia") return FAMILY_DOCUMENT_SOURCE;
      return `Fuente: ${SOURCE_DOCUMENTS[source.document].title}, p. ${source.page}`;
    case "norma":
      return `Fuente: ${source.norm}${source.article ? `, ${source.article}` : ""}`;
    case "app":
      if (source.origin === "registro" || source.recordedBy || source.recordedAt) {
        const who = source.recordedBy ?? "el colegio";
        return source.recordedAt
          ? `Registrado por ${who} el ${formatShortDate(source.recordedAt)}`
          : `Registrado por ${who}`;
      }
      return "Fuente: calendario semanal de Familias Paradise";
    case "registro":
      return source.line;
    case "colegio":
      if (audience === "familia") return FAMILY_SCHOOL_SOURCE;
      return `Fuente: ${source.document}${source.page ? `, p. ${source.page}` : ""}`;
    case "demo":
      return "Fecha de ejemplo";
  }
}

/** The source line of one event: `sourceLine`, plus «Fecha de ejemplo» on a demo entry. */
export function eventSourceLine(
  event: Pick<CalendarEvent, "source" | "example">,
  audience: SourceAudience,
): string {
  const line = sourceLine(event.source, audience);
  return event.example && event.source.kind !== "demo" ? `${line} · Fecha de ejemplo` : line;
}

/** "4:00 p. m." from "16:00"; null without a time. */
export function eventTime(e: Pick<CalendarEvent, "date" | "time">): string | null {
  return e.time ? formatTime(eventStart(e)) : null;
}
