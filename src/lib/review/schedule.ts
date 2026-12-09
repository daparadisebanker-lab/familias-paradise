import type { Tx } from "@/lib/db";
import { limaDateKey } from "@/lib/format";
import { weekSchema, type Week } from "@/lib/domain/schemas";

/**
 * The review week for a moment in time: the school week whose Monday is the latest one on
 * or before today (Lima). The weekend belongs to the week that just ended, so a tutor who
 * opens the review on Saturday still sees Friday's windows.
 */
export async function reviewWeek(tx: Tx, now: Date): Promise<Week | null> {
  const row = await tx.maybeOne(
    `select * from public.weeks where starts_on <= $1::date order by starts_on desc limit 1`,
    [limaDateKey(now)],
  );
  return row ? weekSchema.parse(normaliseWeek(row)) : null;
}

export async function weekById(tx: Tx, id: string): Promise<Week | null> {
  const row = await tx.maybeOne("select * from public.weeks where id = $1", [id]);
  return row ? weekSchema.parse(normaliseWeek(row)) : null;
}

/** Drivers return `date` columns as Date or string; the schema wants "YYYY-MM-DD". */
export function normaliseWeek(row: Record<string, unknown>): Record<string, unknown> {
  const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);
  const ts = (v: unknown) => (v instanceof Date ? v : new Date(String(v)));
  return {
    ...row,
    starts_on: day(row.starts_on),
    ends_on: day(row.ends_on),
    capture_closes_at: ts(row.capture_closes_at),
    send_at: ts(row.send_at),
  };
}

/**
 * When an approved window may go out (the `scheduled_for` the Delivery job reads): the
 * week's send time, or — for a window approved after it, which rolled to Monday (spec §2,
 * §13) — the next delivery run. Delivery sends windows with `scheduled_for <= now`.
 */
export function scheduledFor(sendAt: Date, now: Date): Date {
  return now.getTime() > sendAt.getTime() ? now : sendAt;
}

/** True once the week's send time has passed: what is still unapproved rolls to Monday. */
export function isPastSend(week: Pick<Week, "send_at">, now: Date): boolean {
  return now.getTime() >= week.send_at.getTime();
}
