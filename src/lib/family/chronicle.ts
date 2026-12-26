import "server-only";

import { loadReceivedAnnouncements } from "@/lib/announcements/store";
import { KIND_LABEL } from "@/lib/announcements/model";
import { byMonth, passed, type ChronicleMonth } from "@/lib/calendar/chronicle";
import { eventSourceLine } from "@/lib/calendar/events";
import { EVENT_KIND_LABEL } from "@/lib/calendar/types";
import { withActor, type Actor } from "@/lib/db";
import { limaDateKey } from "@/lib/format";

import type { FamilyCalendar } from "./calendar";
import { DELIVERED } from "./spaces/sql";

/**
 * The family's «Lo que pasó» (SW-05), read as the guardian: the Momentos that arrived for
 * each child, the dates that passed (the calendar's own list) and the announcements they
 * received. Each entry opens the record itself where it has a page.
 */
export async function loadFamilyChronicle(
  actor: Extract<Actor, { kind: "guardian" }>,
  calendar: FamilyCalendar,
  now: Date,
): Promise<ChronicleMonth[]> {
  const [momentos, announcements] = await Promise.all([
    withActor(actor, (tx) =>
      tx.query<{ id: string; student_id: string; moment: string; send_at: Date | string }>(
        `select w.id, w.student_id, w.moment, wk.send_at
           from public.windows w join public.weeks wk on wk.id = w.week_id
          where w.student_id = any($1::uuid[]) and w.status in ${DELIVERED}
            and w.moment is not null and wk.school_year = extract(year from $2::date)`,
        [calendar.children.map((c) => c.id), limaDateKey(now)],
      ),
    ),
    loadReceivedAnnouncements(actor, now, 100),
  ]);
  const name = (id: string) => calendar.children.find((c) => c.id === id)?.firstName ?? "";
  return byMonth([
    ...momentos.map((w) => ({
      id: w.id,
      date: limaDateKey(new Date(w.send_at)),
      kind: `Momento de ${name(w.student_id)}`,
      title: w.moment,
      href: `/ventana/${w.id}`,
      voice: true,
    })),
    // The weekly Momento is already here as what it said, not as a date.
    ...passed(calendar.events, now)
      .filter((e) => e.kind !== "momento")
      .map((e) => ({
        id: e.id,
        date: e.date,
        end: e.end,
        kind: EVENT_KIND_LABEL[e.kind],
        title: e.title,
        body: e.body,
        source: eventSourceLine(e, "familia"),
      })),
    ...announcements.map((a) => ({
      id: a.id,
      date: a.from,
      kind: `${KIND_LABEL[a.kind]} del colegio`,
      title: a.title,
      body: a.body,
    })),
  ]);
}
