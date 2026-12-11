/**
 * Which school weeks make each bimester. The real dates are in the Plan Anual de Trabajo,
 * which is not in this workspace yet (docs/PENDING_SOURCES.md), so the demo splits the 40
 * school weeks into four of ten and says so wherever a bimester's dates are shown.
 * Replace `BIMESTER_WEEKS` (and set `confirmed`) when the plan arrives.
 */
export type Bimester = 1 | 2 | 3 | 4;

export const BIMESTERS: readonly Bimester[] = [1, 2, 3, 4];

export const BIMESTER_CALENDAR = {
  confirmed: false,
  /** For families and students: never the name of an internal document (owner's decision 4). */
  label: "Bimestres de ejemplo",
  /** For staff screens, which may name the document. */
  staffLabel: "Bimestres de ejemplo, pendientes del Plan Anual de Trabajo",
  /** Inclusive school-week numbers of each bimester. */
  weeks: [
    [1, 10],
    [11, 20],
    [21, 30],
    [31, 40],
  ] as const satisfies readonly (readonly [number, number])[],
};

/** «I», «II», «III», «IV». */
export const BIMESTER_ROMAN: Record<Bimester, string> = { 1: "I", 2: "II", 3: "III", 4: "IV" };

/** The bimester a school week belongs to (weeks past the last one stay in the fourth). */
export function bimesterOfWeek(week: number): Bimester {
  const i = BIMESTER_CALENDAR.weeks.findIndex(([from, to]) => week >= from && week <= to);
  if (i >= 0) return (i + 1) as Bimester;
  return week < BIMESTER_CALENDAR.weeks[0][0] ? 1 : 4;
}

/** «II bimestre». */
export function bimesterName(b: Bimester): string {
  return `${BIMESTER_ROMAN[b]} bimestre`;
}

export function isBimester(n: number): n is Bimester {
  return n === 1 || n === 2 || n === 3 || n === 4;
}
