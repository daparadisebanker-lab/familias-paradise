import "server-only";

import { cookies } from "next/headers";

import { isDemo } from "@/lib/env";
import { getClock } from "@/lib/ports";
import { offsetClock, type Clock } from "@/lib/ports/clock";

/**
 * Demo "time travel": the cookie holds "<ISO instant>|<real ms when it was set>", so the
 * travelled clock keeps running forward. Honoured only in demo mode.
 */
export const TIME_TRAVEL_COOKIE = "fp_demo_now";

export function encodeTimeTravel(anchorIso: string, setAtMs = Date.now()): string {
  return `${new Date(anchorIso).toISOString()}|${setAtMs}`;
}

export function decodeTimeTravel(value: string | undefined): Clock | null {
  if (!value) return null;
  const [iso, setAt] = value.split("|");
  const anchor = Date.parse(iso ?? "");
  const start = Number(setAt);
  if (Number.isNaN(anchor) || !Number.isFinite(start)) return null;
  return offsetClock(new Date(anchor), start);
}

/**
 * The clock for this request. Outside demo mode it is the process clock. In demo mode a
 * time-travel cookie (set from /dev) moves "now" for this browser only; scheduled jobs keep
 * using the process clock.
 */
export async function requestClock(): Promise<Clock> {
  if (!isDemo()) return getClock();
  return decodeTimeTravel((await cookies()).get(TIME_TRAVEL_COOKIE)?.value) ?? getClock();
}
