import "server-only";

import { loadEvents } from "@/lib/academics/events";
import type { CalendarEvent } from "@/lib/calendar/types";
import { withActor, type Actor } from "@/lib/db";
import { limaDateKey } from "@/lib/format";

import { doorMomento } from "./doors";
import { loadFamilyYear, type FamilyYear } from "./figures";
import { loadHome, type HomeChild } from "./queries";

/**
 * A child's world (/espacios/[id]): what the world itself shows above and around the eight
 * spaces. The child as Inicio reads them (this week's Momento, or the latest one), the
 * Momento's own words (the child's sentence, the tutor's line), the year for the hilo, when
 * the next Momento arrives and the next dates of the child's section. Read as the guardian.
 */
export interface ChildWorldView {
  child: HomeChild;
  momento: ReturnType<typeof doorMomento>;
  /** The Momento's own words, when there is one. */
  words: { child: string | null; tutor: string | null } | null;
  year: FamilyYear | null;
  nextArrival: Date | null;
  events: CalendarEvent[];
  sectionId: string | null;
}

export async function loadChildWorld(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<ChildWorldView | null> {
  if (actor.kind !== "guardian") return null;
  const home = await loadHome(actor, now);
  const child = home?.children.find((c) => c.student.id === studentId);
  if (!home || !child) return null;
  const [words, sectionId, year] = await Promise.all([
    child.window
      ? withActor(actor, (tx) =>
          tx.maybeOne<{ child_words: string | null; tutor_line: string | null }>(
            `select child_words, tutor_line from public.windows
              where id = $1 and status in ('entregado', 'abierto', 'respondido')`,
            [child.window!.id],
          ),
        )
      : Promise.resolve(null),
    withActor(actor, (tx) =>
      tx.maybeOne<{ section_id: string }>(
        "select section_id from public.students where id = $1",
        [studentId],
      ),
    ),
    loadFamilyYear(actor, studentId, now),
  ]);
  const events = sectionId
    ? await loadEvents(actor, { from: limaDateKey(now), sectionId: sectionId.section_id, limit: 8 })
    : [];
  return {
    child,
    momento: doorMomento(child, now),
    words: words ? { child: words.child_words, tutor: words.tutor_line } : null,
    year,
    nextArrival: home.nextArrival,
    events,
    sectionId: sectionId?.section_id ?? null,
  };
}
