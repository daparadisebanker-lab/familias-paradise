import type { Tx } from "@/lib/db";
import { limaDateKey } from "@/lib/format";

export interface WeekInfo {
  id: string;
  number: number;
  starts_on: string;
  ends_on: string;
  capture_closes_at: Date;
  send_at: Date;
  is_holiday: boolean;
}

const COLUMNS =
  "id, number, starts_on::text as starts_on, ends_on::text as ends_on, capture_closes_at, send_at, is_holiday";

/** The school week that contains `at` (Lima calendar), or null outside the school year. */
export async function weekAt(tx: Tx, at: Date): Promise<WeekInfo | null> {
  const day = limaDateKey(at);
  return tx.maybeOne<WeekInfo & Record<string, unknown>>(
    `select ${COLUMNS} from public.weeks
      where starts_on <= $1::date and ends_on + 2 >= $1::date
      order by starts_on desc limit 1`,
    [day],
  );
}

/** The week whose Friday 4:00 p. m. delivery is the latest one at or before `at`. */
export async function lastDeliveredWeek(tx: Tx, at: Date): Promise<WeekInfo | null> {
  return tx.maybeOne<WeekInfo & Record<string, unknown>>(
    `select ${COLUMNS} from public.weeks
      where send_at <= $1 and not is_holiday
      order by send_at desc limit 1`,
    [at],
  );
}

export async function weekByNumber(
  tx: Tx,
  schoolYear: number,
  number: number,
): Promise<WeekInfo | null> {
  return tx.maybeOne<WeekInfo & Record<string, unknown>>(
    `select ${COLUMNS} from public.weeks where school_year = $1 and number = $2`,
    [schoolYear, number],
  );
}

/** Weekdays (Mon–Fri) of a week as "YYYY-MM-DD", for the "¿Qué día pasó?" choice. */
export function weekdays(week: Pick<WeekInfo, "starts_on">): string[] {
  const [y, m, d] = week.starts_on.split("-").map(Number) as [number, number, number];
  return [0, 1, 2, 3, 4].map((i) => new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10));
}

/** Students write until capture closes on Friday (3:00 p. m.), not on holiday weeks. */
export function writingOpen(week: WeekInfo | null, now: Date): boolean {
  return Boolean(week && !week.is_holiday && now < week.capture_closes_at);
}
