import "server-only";

import { withActor } from "@/lib/db";
import { isDemo } from "@/lib/env";
import type { Clock } from "@/lib/ports/clock";

/**
 * The live demo's shared clock (v2 §6). One clock for both views and every device: an
 * anchor in demo time and the real instant it was set, stored in `public.demo_live` (0041)
 * and read through `public.demo_live_clock()`. Every server instance computes the same "now"
 * (anchor + real time elapsed since it was set), so it holds on serverless, where the
 * env clock (`FAMILIAS_DEMO_NOW`, counted from each instance's boot) does not.
 *
 * Read only in demo mode (requestClock checks first). Each instance keeps the value for
 * `SHARED_CLOCK_TTL_MS`, so a page that asks for the time many times, and two views polling
 * twice a second, cost at most one small read per second; a change made on this instance is
 * seen at once (`rememberSharedClock`), on another within the TTL.
 */
export const SHARED_CLOCK_TTL_MS = 1_000;

export interface SharedClockValue {
  anchor: Date;
  setAt: Date;
}

let memo: { value: SharedClockValue | null; readAt: number } | null = null;

export function clockFrom(v: SharedClockValue): Clock {
  const offset = v.anchor.getTime() - v.setAt.getTime();
  return { now: () => new Date(Date.now() + offset) };
}

/** The demo's "now" as of `v`, at real time `real`. */
export function demoNowOf(v: SharedClockValue, real = Date.now()): Date {
  return new Date(v.anchor.getTime() + (real - v.setAt.getTime()));
}

export async function readSharedClock(): Promise<SharedClockValue | null> {
  if (!isDemo()) return null;
  if (memo && Date.now() - memo.readAt < SHARED_CLOCK_TTL_MS) return memo.value;
  // Anonymous on purpose: the clock is read before the session is resolved, and the
  // function returns only two timestamps (and nothing without the demo seed).
  const row = await withActor({ kind: "anonymous" }, (tx) =>
    tx.maybeOne<{ clock_anchor: Date | string; clock_set_at: Date | string }>(
      "select clock_anchor, clock_set_at from public.demo_live_clock()",
    ),
  );
  const value = row
    ? { anchor: new Date(row.clock_anchor), setAt: new Date(row.clock_set_at) }
    : null;
  memo = { value, readAt: Date.now() };
  return value;
}

/** After this instance set the clock: use the new value at once. */
export function rememberSharedClock(value: SharedClockValue | null): void {
  memo = { value, readAt: Date.now() };
}

/** Tests. */
export function forgetSharedClock(): void {
  memo = null;
}

export async function sharedClock(): Promise<Clock | null> {
  const v = await readSharedClock();
  return v ? clockFrom(v) : null;
}
