import "server-only";

import { loadEvents } from "@/lib/academics/events";
import {
  forViewer,
  gradeOfSection,
  mergeSources,
  momentoEvents,
  type CalendarEvent,
  type CalendarViewer,
} from "@/lib/calendar";
import { schoolCalendar } from "@/lib/calendar/sources";
import { withActor, type Actor } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { limaDateKey } from "@/lib/format";

/**
 * The family calendar (owner's brief §4 and §6 step 4): for each of the guardian's children,
 * every date that reaches that child, from every source the calendar knows:
 *
 *   - the school's documents (content/calendar/*.json, `schoolCalendar()`; empty until the
 *     documents arrive, docs/PENDING_SOURCES.md),
 *   - the app's weeks (a Momento every Friday at 4:00 p. m.; a week without one),
 *   - what the school registered in the app (public.school_events: a teacher's notice for
 *     the section, read as the guardian through RLS).
 *
 * One list for the family: a date reaches the family when it reaches one of the children
 * (never because of a section that is not a child's). On a family with several children, a
 * date that does not reach all of them says whose it is.
 */

export interface CalendarChild {
  id: string;
  firstName: string;
  stage: Stage;
  sectionId: string;
  sectionName: string;
  grade: number | null;
}

export interface FamilyCalendar {
  children: CalendarChild[];
  events: CalendarEvent[];
  /** First and last day of the school year (the view's bounds); null without weeks. */
  first: string | null;
  last: string | null;
  /** School week numbers by the Monday of each week. */
  weekNumbers: Record<string, number>;
}

type WeekRow = {
  number: number;
  starts_on: string;
  ends_on: string;
  send_at: Date | string;
  is_holiday: boolean;
  holiday_label: string | null;
};

export async function loadFamilyCalendar(actor: Actor, now: Date): Promise<FamilyCalendar | null> {
  if (actor.kind !== "guardian") return null;
  const { children, weeks } = await withActor(actor, async (tx) => {
    const kids = await tx.query<{
      id: string;
      first_name: string;
      stage: Stage;
      section_id: string;
      section_name: string;
      school_year: number;
    }>(
      `select st.id, st.first_name, s.stage, s.id as section_id, s.name as section_name,
              s.school_year
         from public.students st join public.sections s on s.id = st.section_id
        where st.id in (select app.my_student_ids()) and st.active
        order by st.birth_date nulls last, st.first_name`,
    );
    const year = kids[0]?.school_year ?? null;
    const rows =
      year === null
        ? []
        : await tx.query<WeekRow>(
            `select number, starts_on::text as starts_on, ends_on::text as ends_on, send_at,
                    is_holiday, holiday_label
               from public.weeks where school_year = $1 order by number`,
            [year],
          );
    return { children: kids, weeks: rows };
  });

  const kids: CalendarChild[] = children.map((c) => ({
    id: c.id,
    firstName: c.first_name,
    stage: c.stage,
    sectionId: c.section_id,
    sectionName: c.section_name,
    grade: gradeOfSection(c.section_name),
  }));
  const first = weeks[0]?.starts_on ?? null;
  const last = weeks.at(-1)?.ends_on ?? null;
  const from = first ?? limaDateKey(now);

  const documents = schoolCalendar();
  const momentos = momentoEvents(weeks);
  // What each child receives, from every source; then one list for the family.
  const perChild = await Promise.all(
    kids.map(async (child) => {
      const viewer: CalendarViewer = {
        stage: child.stage,
        grade: child.grade,
        sectionId: child.sectionId,
        sectionName: child.sectionName,
      };
      const registered = await loadEvents(actor, {
        from,
        sectionId: child.sectionId,
        limit: 500,
      });
      return {
        child,
        events: forViewer(mergeSources(documents, registered, momentos), viewer),
      };
    }),
  );

  const whose = new Map<string, string[]>();
  for (const { child, events } of perChild)
    for (const e of events) whose.set(e.id, [...(whose.get(e.id) ?? []), child.firstName]);
  const merged = mergeSources(...perChild.map((p) => p.events)).map((e) => {
    const names = whose.get(e.id) ?? [];
    // Several children and not all of them: say whose date it is.
    if (kids.length > 1 && names.length < kids.length && e.audience.scope !== "all")
      return { ...e, title: `${e.title} · ${joinNames(names)}` };
    return e;
  });

  const weekNumbers: Record<string, number> = {};
  for (const w of weeks) weekNumbers[w.starts_on] = w.number;

  return { children: kids, events: merged, first, last, weekNumbers };
}

/** «Valentina», «Valentina y Mateo», «Ana, Luis y Mateo». */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}
