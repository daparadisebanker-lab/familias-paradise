import "server-only";

import { loadEvents } from "@/lib/academics/events";
import { activitiesFor, activitySourceLine, type SchoolActivity } from "@/lib/calendar/activities";
import { eventSourceLine, upcoming } from "@/lib/calendar/events";
import type { CalendarEvent } from "@/lib/calendar/types";
import type { Actor } from "@/lib/db";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { limaDateKey, limaParts, numberWord } from "@/lib/format";

import { loadSpaceChild, loadSpaceChildren, MONTHS_LONG, type SpaceChild } from "./child";
import type { SpacePanelData } from "./types";
import { spaceHref, spaceName } from "./types";

/**
 * Comunidad: the school's life around the child. The dates the school registered for the
 * child's section, grade or stage (public.school_events, read as the guardian; demo entries
 * say «Fecha de ejemplo»), and the school's 2027 activities for the stage, which have no
 * dates yet (content/activities/plan-actividades-2027.json, decision 3: never a date
 * invented). No student photo is presented as a named child; no count of students.
 */

export interface ComunidadChild {
  child: SpaceChild;
  /** Dates still ahead that reach this child, in reading order. */
  next: CalendarEvent[];
  activities: SchoolActivity[];
}

async function forChild(actor: Actor, child: SpaceChild, now: Date): Promise<ComunidadChild> {
  const events = await loadEvents(actor, {
    from: limaDateKey(now),
    sectionId: child.sectionId,
    limit: 20,
  });
  return {
    child,
    next: upcoming(
      events.filter((e) => e.kind !== "momento"),
      now,
      12,
    ),
    activities: activitiesFor(child.stage, child.grade === null ? [] : [child.grade]),
  };
}

/** Comunidad for the whole family (the page): one entry per child. */
export async function loadComunidad(actor: Actor, now: Date): Promise<ComunidadChild[]> {
  const children = await loadSpaceChildren(actor);
  return Promise.all(children.map((c) => forChild(actor, c, now)));
}

const WEEKDAYS_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** «jueves 3 de junio». */
function longDay(day: string): string {
  const p = limaParts(day);
  return `${WEEKDAYS_LONG[p.weekday]} ${p.day} de ${MONTHS_LONG[p.month - 1]}`;
}

/** The Comunidad panel. Pure (unit tested). */
export function comunidadPanel(c: ComunidadChild, now: Date): SpacePanelData {
  const { child } = c;
  const next = c.next[0];
  const base = {
    key: "comunidad" as const,
    name: spaceName("comunidad", child.stage),
    href: spaceHref("comunidad", child.id, child.stage),
  };
  if (next) {
    const today = limaDateKey(now);
    const label =
      next.date <= today ? "Hoy" : `Por venir en ${MONTHS_LONG[limaParts(next.date).month - 1]}`;
    return {
      ...base,
      state: { kind: next.date <= today ? "nuevo" : "por_venir", label },
      sentence: `${next.title}, ${longDay(next.date)}.`,
      source: eventSourceLine(next, "familia"),
      figure: { kind: "fecha", date: next.date, activities: c.activities.length },
    };
  }
  const n = c.activities.length;
  return {
    ...base,
    state: { kind: "sin_registros", label: "Sin fechas todavía" },
    sentence:
      n === 0
        ? `Todavía no hay actividades del colegio registradas para ${STAGE_LABEL[child.stage]}.`
        : `${numberWord(n, true)} actividades del colegio en ${STAGE_LABEL[child.stage]} este año, todavía sin fecha.`,
    source: activitySourceLine("familia"),
    figure: { kind: "fecha", date: null, activities: n },
  };
}

export async function loadComunidadPanel(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<SpacePanelData | null> {
  const child = await loadSpaceChild(actor, studentId);
  if (!child) return null;
  return comunidadPanel(await forChild(actor, child, now), now);
}
