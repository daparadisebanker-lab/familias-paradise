/**
 * The school's 24-hour promise (spec §9, E7-04): every family reply is acknowledged by the
 * tutor within 24 hours. The reminder goes out when 6 hours are left.
 */
export const PROMISE_HOURS = 24;
export const REMIND_AFTER_HOURS = 18;
const HOUR = 3_600_000;

export function dueAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + PROMISE_HOURS * HOUR);
}

export type PromiseState =
  | { kind: "acknowledged" }
  | { kind: "on_time"; hoursLeft: number }
  | { kind: "due_soon"; hoursLeft: number }
  | { kind: "overdue"; hoursLate: number };

/** Where a reply stands against the promise at `now`. */
export function promiseState(createdAt: Date, acknowledged: boolean, now: Date): PromiseState {
  if (acknowledged) return { kind: "acknowledged" };
  const left = (dueAt(createdAt).getTime() - now.getTime()) / HOUR;
  if (left < 0) return { kind: "overdue", hoursLate: Math.ceil(-left) };
  if (left <= PROMISE_HOURS - REMIND_AFTER_HOURS)
    return { kind: "due_soon", hoursLeft: Math.floor(left) };
  return { kind: "on_time", hoursLeft: Math.floor(left) };
}

/** Replies older than this instant and still unacknowledged get a reminder. */
export function remindBefore(now: Date): Date {
  return new Date(now.getTime() - REMIND_AFTER_HOURS * HOUR);
}
