/**
 * Fixtures for the calendar gallery, and only for it. Two kinds of data:
 *
 * - The seed's school weeks (40 weeks from Monday 1 March 2027, a long holiday in week 4) as
 *   the app turns them into dates: a Momento every Friday at 4:00 p. m. Fictional calendar,
 *   real rule (src/lib/calendar/momento.ts).
 * - EXAMPLE school dates. They are NOT the school's: the Plan Anual de Trabajo, the PEI and
 *   the Reglamento Interno are not in this workspace (docs/PENDING_SOURCES.md). Every one
 *   has `source: { kind: "demo" }`, so it renders «Fecha de ejemplo», and its title says
 *   «(ejemplo)». Never import this file outside /dev/galeria.
 */
import { addDays } from "@/lib/format";
import { momentoEvents, type CalendarEvent, type MomentoWeek } from "@/lib/calendar";
import { sendAt } from "@/seed/calendar";
import { DEMO_NOW, HOLIDAY_WEEK, WEEK_COUNT, YEAR_STARTS_ON } from "@/seed/data";

/** The gallery's fixed clock: the demo's Thursday 27 May 2027, 10:00 a. m. (Lima). */
export const NOW = new Date(DEMO_NOW);
export const TODAY = "2027-05-27";

/** The seed's weeks as week rows. */
export function seedWeeks(): MomentoWeek[] {
  return Array.from({ length: WEEK_COUNT }, (_, i) => {
    const starts_on = addDays(YEAR_STARTS_ON, i * 7);
    const holiday = i + 1 === HOLIDAY_WEEK.number;
    return {
      number: i + 1,
      starts_on,
      ends_on: addDays(starts_on, 4),
      send_at: sendAt(i + 1),
      is_holiday: holiday,
      holiday_label: holiday ? HOLIDAY_WEEK.label : null,
    };
  });
}

/** School week numbers by Monday, for the month grid's gutter. */
export function seedWeekNumbers(): Record<string, number> {
  return Object.fromEntries(seedWeeks().map((w) => [w.starts_on, w.number ?? 0]));
}

/** First and last school day of the seed's year. */
export const YEAR_FIRST = YEAR_STARTS_ON;
export const YEAR_LAST = addDays(YEAR_STARTS_ON, WEEK_COUNT * 7 - 3);

/** The Momentos the app produces from the seed's weeks (source: the app's weekly calendar). */
export const MOMENTOS: CalendarEvent[] = momentoEvents(seedWeeks());

const demo = { kind: "demo" } as const;
const all = { scope: "all" } as const;

/** One example of each kind of school date, around the demo's today. All «Fecha de ejemplo». */
export const EXAMPLES: CalendarEvent[] = [
  {
    id: "ejemplo:feriado",
    date: "2027-05-17",
    kind: "feriado",
    title: "Feriado (ejemplo)",
    audience: all,
    source: demo,
  },
  {
    id: "ejemplo:actividad",
    date: "2027-05-27",
    time: "09:00",
    kind: "actividad",
    title: "Actividad del colegio (ejemplo)",
    audience: all,
    source: demo,
  },
  {
    id: "ejemplo:aviso",
    date: "2027-05-27",
    kind: "aviso",
    title: "Aviso de la tutoría (ejemplo)",
    audience: { scope: "section", sections: ["4.º B"] },
    source: demo,
  },
  {
    id: "ejemplo:revision",
    date: "2027-05-31",
    end: "2027-06-04",
    kind: "revision_bimestre",
    title: "Revisión del bimestre (ejemplo)",
    audience: { scope: "stage", stages: ["global_primary", "global_secondary"] },
    source: demo,
  },
  {
    id: "ejemplo:evaluacion",
    date: "2027-06-08",
    kind: "evaluacion",
    title: "Evaluación de unidad (ejemplo)",
    audience: { scope: "grade", stage: "global_primary", grades: [4] },
    source: demo,
  },
  {
    id: "ejemplo:informe",
    date: "2027-06-11",
    kind: "informe",
    title: "Entrega del informe del bimestre (ejemplo)",
    audience: all,
    source: demo,
  },
  {
    id: "ejemplo:conferencia",
    date: "2027-06-17",
    time: "15:00",
    kind: "conferencia",
    title: "Conferencia dirigida por estudiantes (ejemplo)",
    audience: { scope: "stage", stages: ["global_primary"] },
    source: demo,
  },
  {
    id: "ejemplo:early-years",
    date: "2027-05-19",
    kind: "actividad",
    title: "Actividad de Early Years (ejemplo)",
    audience: { scope: "stage", stages: ["early_years"] },
    source: demo,
  },
];
