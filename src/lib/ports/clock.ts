/**
 * Clock port. All "now" in the product comes from here (never `new Date()` in domain
 * code), so tests can freeze time and demo mode can travel to a school week of 2027.
 * Calendar logic is always America/Lima (see src/lib/format).
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** Always the same instant (tests). */
export function fixedClock(at: Date | string): Clock {
  const t = new Date(at).getTime();
  if (Number.isNaN(t)) throw new RangeError(`Invalid clock instant: ${String(at)}`);
  return { now: () => new Date(t) };
}

/** Starts at `anchor` and runs forward in real time (demo mode). */
export function offsetClock(anchor: Date | string, realStart = Date.now()): Clock {
  const offset = new Date(anchor).getTime() - realStart;
  if (Number.isNaN(offset)) throw new RangeError(`Invalid clock anchor: ${String(anchor)}`);
  return { now: () => new Date(Date.now() + offset) };
}
