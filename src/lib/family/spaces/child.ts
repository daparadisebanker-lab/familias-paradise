import "server-only";

import { BIMESTER_CALENDAR, bimesterOfWeek, type Bimester } from "@/lib/academics/bimesters";
import { gradeOfSection } from "@/lib/calendar";
import { withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { addDays, limaDateKey, limaParts } from "@/lib/format";

import type { Pronoun, TutorTitle } from "../addressing";

/**
 * What every space loader needs to know about the child and about the school's time. Read
 * as the guardian: a child who is not one of their own verified children is simply absent
 * (null), exactly like a missing id.
 */
export interface SpaceChild {
  id: string;
  firstName: string;
  pronoun: Pronoun;
  stage: Stage;
  sectionId: string;
  sectionName: string;
  gradeLabel: string;
  /** «4.º B» → 4; «Sala de 4 años» → 4. */
  grade: number | null;
  schoolYear: number;
  tutorName: string | null;
  tutorTitle: TutorTitle;
}

type ChildRow = {
  id: string;
  first_name: string;
  family_pronoun: Pronoun;
  stage: Stage;
  section_id: string;
  section_name: string;
  grade_label: string;
  school_year: number;
  tutor_name: string | null;
  tutor_title: TutorTitle;
};

const CHILD_SQL = `
  select st.id, st.first_name, st.family_pronoun, s.stage, s.id as section_id,
         s.name as section_name, s.grade_label, s.school_year, t.display_name as tutor_name,
         s.tutor_title
    from public.students st
    join public.sections s on s.id = st.section_id
    left join public.staff t on t.id = s.tutor_staff_id
   where st.id in (select app.my_student_ids()) and st.active`;

function toChild(r: ChildRow): SpaceChild {
  return {
    id: r.id,
    firstName: r.first_name,
    pronoun: r.family_pronoun,
    stage: r.stage,
    sectionId: r.section_id,
    sectionName: r.section_name,
    gradeLabel: r.grade_label,
    grade: gradeOfSection(r.section_name),
    schoolYear: Number(r.school_year),
    tutorName: r.tutor_name,
    tutorTitle: r.tutor_title,
  };
}

/** One of the guardian's own children, inside a transaction already open as the guardian. */
export async function childIn(tx: Tx, studentId: string): Promise<SpaceChild | null> {
  const row = await tx.maybeOne<ChildRow>(`${CHILD_SQL} and st.id = $1`, [studentId]);
  return row ? toChild(row) : null;
}

/** The guardian's verified children, in the order of Inicio (eldest first). */
export async function loadSpaceChildren(actor: Actor): Promise<SpaceChild[]> {
  if (actor.kind !== "guardian") return [];
  return withActor(actor, async (tx) =>
    (await tx.query<ChildRow>(`${CHILD_SQL} order by st.birth_date nulls last, st.first_name`)).map(
      toChild,
    ),
  );
}

/** One child, or null when it is not the guardian's (or not there). */
export async function loadSpaceChild(actor: Actor, studentId: string): Promise<SpaceChild | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, (tx) => childIn(tx, studentId));
}

/**
 * The school's time on a day: this week, the bimester it belongs to (the example split,
 * `BIMESTER_CALENDAR`, until the school's plan arrives) with its first and last day, and the
 * Monday of this calendar week (what «nuevo desde el lunes» counts from).
 */
export interface SchoolTerm {
  today: string;
  /** Monday of the calendar week of `today`. */
  monday: string;
  /** Today's school week (the last one begun), or null before the year. */
  week: number | null;
  bimester: Bimester;
  /** The bimester's school weeks, inclusive. */
  weeks: readonly [number, number];
  /** First day of its first week and last day of its last week (null without weeks). */
  from: string | null;
  to: string | null;
  /** Its weeks begun so far (0 before it starts). */
  weeksSoFar: number;
}

export async function schoolTermIn(tx: Tx, now: Date, schoolYear: number): Promise<SchoolTerm> {
  const today = limaDateKey(now);
  const dow = limaParts(today).weekday; // 0 = Sunday
  const monday = addDays(today, dow === 0 ? -6 : 1 - dow);
  const weeks = await tx.query<{ number: number; starts_on: string; ends_on: string }>(
    `select number, starts_on::text as starts_on, ends_on::text as ends_on
       from public.weeks where school_year = $1 order by number`,
    [schoolYear],
  );
  return termOf(weeks, today, monday);
}

/** Pure part of schoolTermIn (unit tested). */
export function termOf(
  weeks: readonly { number: number; starts_on: string; ends_on: string }[],
  today: string,
  monday: string,
): SchoolTerm {
  const begun = weeks.filter((w) => w.starts_on <= today);
  const week = begun.at(-1)?.number ?? null;
  const bimester = bimesterOfWeek(week ?? 1);
  const range = BIMESTER_CALENDAR.weeks[bimester - 1]!;
  const inside = weeks.filter((w) => w.number >= range[0] && w.number <= range[1]);
  return {
    today,
    monday,
    week,
    bimester,
    weeks: range,
    from: inside[0]?.starts_on ?? null,
    to: inside.at(-1)?.ends_on ?? null,
    weeksSoFar: week === null ? 0 : Math.max(0, Math.min(week, range[1]) - range[0] + 1),
  };
}

/** Long month names, as Peru writes them (setiembre). */
export const MONTHS_LONG = [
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

/** «mayo» for "2027-05-…". */
export function monthOf(day: string): string {
  return MONTHS_LONG[limaParts(day).month - 1]!;
}

/** «Valentina», «Valentina y Mateo», «Ana, Luis y Mateo». */
export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} y ${words.at(-1)}`;
}
