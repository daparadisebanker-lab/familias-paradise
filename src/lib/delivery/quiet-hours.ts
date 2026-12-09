import { limaParts } from "@/lib/format";

import { DELIVERY_POLICY } from "./policy";

/**
 * Quiet hours (E5-07): no message lands between `start` and `end`, Lima wall-clock. Lima is
 * UTC−5 all year (no daylight saving), so minutes since Lima midnight map to instants
 * with a fixed offset.
 */
export interface QuietHours {
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}

const LIMA_OFFSET_MS = 5 * 3_600_000;

function minutes(hhmm: string): number {
  const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(hhmm);
  if (!m) throw new RangeError(`Invalid time: ${hhmm}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new RangeError(`Invalid time: ${hhmm}`);
  return h * 60 + min;
}

export function quietHoursFor(
  pref: { quiet_start: string | null; quiet_end: string | null } | null,
): QuietHours {
  if (pref?.quiet_start && pref.quiet_end) {
    return { start: pref.quiet_start.slice(0, 5), end: pref.quiet_end.slice(0, 5) };
  }
  return DELIVERY_POLICY.quietDefault;
}

/** True when `at` falls inside the quiet period (which may cross midnight). */
export function isQuiet(at: Date, quiet: QuietHours): boolean {
  const p = limaParts(at);
  const now = p.hour * 60 + p.minute;
  const s = minutes(quiet.start);
  const e = minutes(quiet.end);
  return s < e ? now >= s && now < e : now >= s || now < e;
}

/** The first instant at or after `at` outside the quiet period. */
export function nextAllowed(at: Date, quiet: QuietHours): Date {
  if (!isQuiet(at, quiet)) return at;
  const e = minutes(quiet.end);
  // Lima midnight of `at`, as an instant.
  const limaMs = at.getTime() - LIMA_OFFSET_MS;
  const midnight = Math.floor(limaMs / 86_400_000) * 86_400_000 + LIMA_OFFSET_MS;
  let candidate = midnight + e * 60_000;
  if (candidate <= at.getTime()) candidate += 86_400_000;
  return new Date(candidate);
}
