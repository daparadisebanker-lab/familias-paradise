/**
 * Counting records for the tally figures. Counts only: no percentages, averages or ranks
 * (docs/VISUAL_VISION.md §3). Pure and unit tested (tests/viz/tally.test.ts).
 */
import { PDP_QUESTIONS, type PdpQuestion } from "@/lib/domain/enums";

import type { Count, QuestionCounts, WeekCount } from "./types";

/**
 * How many windows spoke of each of the four questions, and how many of none. Takes any
 * rows with a `pdp` field (ThreadItem fits); hard-week windows count where their question is.
 */
export function tallyByQuestion(items: readonly { pdp: PdpQuestion | null }[]): QuestionCounts {
  const out = { ser: 0, oficio: 0, caracter: 0, contribucion: 0, none: 0 } as QuestionCounts;
  for (const it of items) {
    if (it.pdp && (PDP_QUESTIONS as readonly string[]).includes(it.pdp)) out[it.pdp] += 1;
    else out.none += 1;
  }
  return out;
}

/**
 * Generic tally: groups `items` by `key(item)` and counts them, labelled with `label(key)`.
 * Order: the order of `keys` when given (keys with no items are kept, with 0), otherwise
 * first appearance. Items whose key is null are left out.
 */
export function tallyBy<T>(
  items: readonly T[],
  key: (item: T) => string | null,
  label: (key: string) => string,
  keys?: readonly string[],
): Count[] {
  const counts = new Map<string, number>();
  for (const k of keys ?? []) counts.set(k, 0);
  for (const it of items) {
    const k = key(it);
    if (k === null) continue;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].map(([k, n]) => ({ key: k, label: label(k), n }));
}

/** The largest count, never below 1 (a scale for bars; 0 would divide by zero). */
export function scaleMax(values: readonly number[], floor = 1): number {
  return Math.max(floor, ...values.filter((v) => Number.isFinite(v)));
}

/**
 * Share of a whole as a fraction in [0, 1] for drawing (a bar's length, how far a square
 * fills). For drawing only: figures say counts ("15 de 18"), never percentages.
 */
export function fillFraction(n: number, of: number): number {
  if (!(of > 0) || !(n > 0)) return 0;
  return Math.min(1, n / of);
}

/**
 * A count series as one value per axis week (0 where the series has no row), for weeks up to
 * `lastWeek`; later weeks are left out (null) so a figure never draws the future.
 */
export function seriesByWeek(
  weekNumbers: readonly number[],
  values: readonly WeekCount[],
  lastWeek: number | null,
): (number | null)[] {
  const byWeek = new Map(values.map((v) => [v.week, v.n]));
  return weekNumbers.map((w) => (lastWeek !== null && w > lastWeek ? null : (byWeek.get(w) ?? 0)));
}

/** "1 Momento", "11 Momentos": a count with its noun. */
export function countNoun(n: number, one: string, other: string): string {
  return `${n} ${n === 1 ? one : other}`;
}
