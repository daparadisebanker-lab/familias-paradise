import type { Tx } from "@/lib/db";
import { weekSchema, type Week } from "@/lib/domain/schemas";
import { limaDateKey } from "@/lib/format";

/**
 * The school week a moment belongs to (spec §2): Monday to Friday in Lima, open for capture
 * until `capture_closes_at` (Friday 3:00 p. m.). Holiday weeks have no cycle.
 */
export type WeekState =
  | { kind: "open"; week: Week }
  | { kind: "closed"; week: Week; next: Week | null }
  | { kind: "holiday"; week: Week; next: Week | null }
  | { kind: "none"; next: Week | null };

const WEEK_COLUMNS =
  "id, school_year, number, starts_on::text as starts_on, ends_on::text as ends_on, capture_closes_at, send_at, is_holiday, holiday_label";

export async function weekStateAt(tx: Tx, at: Date): Promise<WeekState> {
  const day = limaDateKey(at);
  const row = await tx.maybeOne(
    `select ${WEEK_COLUMNS} from public.weeks where starts_on <= $1::date and ends_on >= $1::date
      order by starts_on desc limit 1`,
    [day],
  );
  const nextRow = await tx.maybeOne(
    `select ${WEEK_COLUMNS} from public.weeks where starts_on > $1::date and not is_holiday
      order by starts_on limit 1`,
    [day],
  );
  const next = nextRow ? weekSchema.parse(nextRow) : null;
  if (!row) return { kind: "none", next };
  const week = weekSchema.parse(row);
  if (week.is_holiday) return { kind: "holiday", week, next };
  if (at.getTime() >= week.capture_closes_at.getTime()) return { kind: "closed", week, next };
  return { kind: "open", week };
}
