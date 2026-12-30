import "server-only";

import { cookies } from "next/headers";

import { sharedClock } from "@/lib/demo/clock";
import { env, isDemo } from "@/lib/env";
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

/** Where a visitor's demo starts when nothing else says: the seed's Thursday, 10:00 a. m. in Lima. */
export const DEMO_START = "2027-05-27T10:00:00-05:00";

/**
 * On the hosted demo the process clock is the real date, months away from the seed's week.
 * The time-travel value a sign-in from /dev should set, or null when this browser, the live
 * demo or `FAMILIAS_DEMO_NOW` already says what time it is.
 */
export async function demoStart(): Promise<string | null> {
  if (!isDemo() || env().FAMILIAS_DEMO_NOW) return null;
  if (decodeTimeTravel((await cookies()).get(TIME_TRAVEL_COOKIE)?.value)) return null;
  return (await sharedClock()) ? null : encodeTimeTravel(DEMO_START);
}

/**
 * The clock for this request. Outside demo mode it is the process clock. In demo mode a
 * time-travel cookie (set from /dev) moves "now" for this browser only; otherwise the live
 * demo's shared clock (src/lib/demo/clock.ts: one "now" for both views and every device,
 * moved by «Adelantar al viernes 4:00 p. m.» and «Reiniciar») when one is set; otherwise
 * the process clock. The live demo's views never carry the time-travel cookie (src/proxy.ts
 * drops it), so both views always agree. Scheduled jobs keep using the process clock.
 */
export async function requestClock(): Promise<Clock> {
  if (!isDemo()) return getClock();
  let value: string | undefined;
  try {
    value = (await cookies()).get(TIME_TRAVEL_COOKIE)?.value;
  } catch (error) {
    // Once a response has closed (the browser moved on mid-render), Next.js starts the
    // request's after() callbacks and refuses cookies() to whatever is still rendering for
    // it. Nobody will see that render: use the process clock instead of failing it.
    if (!isAfterPhaseError(error)) throw error;
  }
  return decodeTimeTravel(value) ?? (await sharedClock()) ?? getClock();
}

function isAfterPhaseError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("inside `after()`");
}
