/**
 * Pure arithmetic for the leadership insights (spec §14). No targets, no judgement and no
 * rates: the school asked to read whole numbers ("88 de 153 familias"), so a measure is a
 * count and the whole it is counted out of, and these functions say when there is no whole.
 */
export interface Share {
  /** How many were counted ("88"). */
  n: number;
  /** Out of how many ("135"): zero when there was nothing to count. */
  of: number;
}

export function share(n: number, of: number): Share {
  return { n, of };
}

/** "88 de 135", or "—" when there is no whole to count out of (no data, not zero). */
export function formatShare(s: Share): string {
  return s.of > 0 ? `${s.n} de ${s.of}` : "—";
}

/** Weeks needed before targets are discussed (spec §14). */
export const WEEKS_BEFORE_TARGETS = 4;

/** Weeks that already had a Friday delivery with at least one window delivered. */
export function weeksWithData(
  trend: { delivered: number; send_at: Date | string }[],
  now: Date,
): number {
  return trend.filter((w) => w.delivered > 0 && new Date(w.send_at) <= now).length;
}

/** US dollars from micro-dollars, two decimals ("US$ 1.24"). */
export function formatUsd(micros: number | bigint | null): string {
  if (micros === null) return "—";
  const v = Number(micros) / 1_000_000;
  return `US$ ${v.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function toNumber(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export interface SectionRow {
  week_id: string;
  section_id: string;
  section_name: string;
  stage: "early_years" | "global_primary" | "global_secondary";
  enrolled: number;
  absent: number;
  no_classes: boolean;
  with_moment: number;
  delivered: number;
  opened: number;
  opened_before_monday: number;
  replied: number;
  approved_by_deadline: number;
  pending_at_deadline: number;
  failed_deliveries: number;
  without_channel: number;
  drafted: number;
  first_pass: number;
  captures: number;
  capture_seconds_median: number | null;
  review_minutes: number | null;
  cost_usd_micros: number;
}

export type Totals = Omit<
  SectionRow,
  | "week_id"
  | "section_id"
  | "section_name"
  | "stage"
  | "no_classes"
  | "capture_seconds_median"
  | "review_minutes"
>;

const SUMMED = [
  "enrolled",
  "absent",
  "with_moment",
  "delivered",
  "opened",
  "opened_before_monday",
  "replied",
  "approved_by_deadline",
  "pending_at_deadline",
  "failed_deliveries",
  "without_channel",
  "drafted",
  "first_pass",
  "captures",
  "cost_usd_micros",
] as const satisfies readonly (keyof Totals)[];

export function totals(rows: SectionRow[]): Totals {
  const out = Object.fromEntries(SUMMED.map((k) => [k, 0])) as Totals;
  for (const r of rows) for (const k of SUMMED) out[k] += r[k];
  return out;
}

/** Median of the section medians is not a median; report the range of section medians. */
export function medianRange(values: (number | null)[]): { min: number; max: number } | null {
  const v = values.filter((x): x is number => x !== null);
  if (v.length === 0) return null;
  return { min: Math.min(...v), max: Math.max(...v) };
}

/** Group section rows by stage, in the school's order. */
export function byStage<T extends { stage: SectionRow["stage"] }>(
  rows: T[],
): { stage: SectionRow["stage"]; rows: T[] }[] {
  const order: SectionRow["stage"][] = ["early_years", "global_primary", "global_secondary"];
  return order
    .map((stage) => ({ stage, rows: rows.filter((r) => r.stage === stage) }))
    .filter((g) => g.rows.length > 0);
}
