import { formatThreadLabel, NBSP } from "@/lib/format";

import type { AxisWeek } from "./types";

/** The fields of a week row the axis needs. `WeekInfo` (family, student) fits as it is. */
export interface WeekRowLike {
  number: number;
  /** Monday, "YYYY-MM-DD". */
  starts_on: string;
  /** Friday, "YYYY-MM-DD". */
  ends_on: string;
  is_holiday?: boolean;
  holiday_label?: string | null;
}

/** es-PE month abbreviations, as `src/lib/format` writes them ("set", not "sep"). */
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

function monthOf(day: string): number {
  const m = /^\d{4}-(\d{2})-\d{2}$/.exec(day);
  if (!m) throw new RangeError(`Expected YYYY-MM-DD, got ${day}`);
  return Number(m[1]);
}

/**
 * The week axis of a figure, sorted by number: each week's label ("Sem 9 · 30 abr"), its
 * month tick (at the first week whose Monday falls in a new month) and its state. Weeks
 * after `today` are `por_venir`; holiday weeks are `feriado` whenever they fall; with
 * `today` null (the year is over, or the figure has no "now") every other week is `lectiva`.
 */
export function weekAxis(rows: readonly WeekRowLike[], today: number | null): AxisWeek[] {
  const sorted = [...rows].sort((a, b) => a.number - b.number);
  let lastMonth = -1;
  return sorted.map((w) => {
    const month = monthOf(w.starts_on);
    const tick = month !== lastMonth ? MONTHS[month - 1]! : null;
    lastMonth = month;
    const state = w.is_holiday
      ? "feriado"
      : today !== null && w.number > today
        ? "por_venir"
        : "lectiva";
    return {
      number: w.number,
      label: formatThreadLabel(w),
      tick,
      state,
      note: w.is_holiday ? (w.holiday_label ?? "Feriado") : null,
    };
  });
}

/**
 * Week numbers as one phrase, contiguous runs joined: [6] → "Sem 6", [6, 7] → "Sem 6 y 7",
 * [6, 7, 8] → "Sem 6–8", [2, 3, 5] → "Sem 2, 3 y 5", [2, 3, 4, 7] → "Sem 2–4 y 7".
 */
export function formatWeekRun(numbers: readonly number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  if (sorted.length === 0) return "";
  const runs: [number, number][] = [];
  for (const n of sorted) {
    const last = runs.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  // A run of two reads better as two numbers ("6 y 7") than as a range ("6–7").
  const parts = runs.flatMap(([a, b]) =>
    a === b ? [String(a)] : b === a + 1 ? [String(a), String(b)] : [`${a}–${b}`],
  );
  const phrase =
    parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)!}`;
  return `Sem${NBSP}${phrase}`;
}
