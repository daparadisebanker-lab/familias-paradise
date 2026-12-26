import { limaParts } from "@/lib/format";
import { periodAt, type Period } from "@/lib/timetable/model";

import type { NowMark } from "./WeekGrid";

/** Where the week stands at `now`: today's column and the hour that is running. */
export function nowMark(periods: readonly Period[], now: Date): NowMark | null {
  const p = limaParts(now);
  if (p.weekday < 1 || p.weekday > 5) return null;
  const at = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  return { weekday: p.weekday, position: periodAt(periods, at)?.position ?? null };
}
