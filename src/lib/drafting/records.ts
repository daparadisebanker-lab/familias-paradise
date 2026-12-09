import type { Tx } from "@/lib/db";
import type { PdpQuestion } from "@/lib/domain/enums";

import type { DraftContext } from "./core";
import type { GoalRef, RutaRef, UnitRef } from "./linking";

/**
 * The school records a draft (and a re-check) may draw on, read in the caller's
 * transaction: the section roster, staff first names (a signature is not another student),
 * the syllabus units for the observed day, the goals the student shared with the family
 * (E3-04) and the month's Ruta de familias practice.
 */
/** Bimester of a school week (assumption until the school calendar is loaded: 10 weeks each). */
export function bimesterOfWeek(week: number): number {
  return Math.min(4, Math.max(1, Math.ceil(week / 10)));
}

export async function loadRecords(
  tx: Tx,
  args: {
    sectionId: string;
    studentId: string;
    observedOn: string | null;
    schoolYear: number;
    weekNumber: number;
  },
): Promise<Pick<DraftContext, "roster" | "staffFirstNames" | "units" | "goals" | "ruta">> {
  const roster = await tx.query<{ id: string; first_name: string; last_name: string }>(
    "select id, first_name, last_name from public.students where section_id = $1 and active order by first_name",
    [args.sectionId],
  );
  const staff = await tx.query<{ display_name: string }>("select display_name from public.staff");
  const staffFirstNames = staff
    .map((s) =>
      s.display_name
        .split(/\s+/)
        .find((p) => p.length > 2 && !/^(prof|miss|ps|mr|mrs)\.?$/i.test(p)),
    )
    .filter((x): x is string => Boolean(x));

  const unitRows = await tx.query<{
    id: string;
    area: string;
    title: string;
    bimester: number;
    outcomes: { code: string; text: string }[];
    starts_on: string | null;
    ends_on: string | null;
  }>(
    `select id, area, title, bimester, outcomes,
            to_char(starts_on, 'YYYY-MM-DD') as starts_on, to_char(ends_on, 'YYYY-MM-DD') as ends_on
       from public.syllabus_units where section_id = $1 order by bimester desc, area, unit`,
    [args.sectionId],
  );
  const bimester = bimesterOfWeek(args.weekNumber);
  const d = args.observedOn;
  const current = (u: (typeof unitRows)[number]) =>
    d && u.starts_on && u.ends_on ? u.starts_on <= d && d <= u.ends_on : u.bimester === bimester;
  // Current units first, then earlier ones (a moment can draw on what was learnt before).
  const units: UnitRef[] = [
    ...unitRows.filter(current),
    ...unitRows.filter(
      (u) => !current(u) && (u.starts_on && d ? u.starts_on <= d : u.bimester <= bimester),
    ),
  ]
    .slice(0, 12)
    .map((u) => ({
      id: u.id,
      area: u.area,
      title: u.title,
      bimester: u.bimester,
      outcomes: u.outcomes ?? [],
    }));

  // E3-04: only goals the student shared with the family may reach family-facing text.
  const goals = await tx.query<{ id: string; question: PdpQuestion; text: string }>(
    `select id, question::text as question, text from public.mapa_goals
      where student_id = $1 and shared_with_family order by updated_at desc limit 6`,
    [args.studentId],
  );
  const month = d ? Number(d.slice(5, 7)) : null;
  const ruta = month
    ? await tx.maybeOne<RutaRef>(
        "select id, title, practice from public.ruta_practices where school_year = $1 and month = $2",
        [args.schoolYear, month],
      )
    : null;
  return {
    roster: roster.map((r) => ({
      studentId: r.id,
      firstName: r.first_name,
      lastName: r.last_name,
    })),
    staffFirstNames,
    units,
    goals: goals as GoalRef[],
    ruta,
  };
}
