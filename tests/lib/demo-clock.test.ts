import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const reads = vi.fn();
vi.mock("@/lib/db", () => ({
  withActor: (_actor: unknown, fn: (tx: unknown) => unknown) =>
    fn({ maybeOne: (...args: unknown[]) => reads(...args) }),
}));

const { resetEnvCache } = await import("@/lib/env");
const {
  clockFrom,
  demoNowOf,
  forgetSharedClock,
  readSharedClock,
  rememberSharedClock,
  SHARED_CLOCK_TTL_MS,
  sharedClock,
} = await import("@/lib/demo/clock");

const ANCHOR = new Date("2027-05-28T21:00:00Z");

beforeEach(() => {
  vi.stubEnv("FAMILIAS_DEMO", "1");
  resetEnvCache();
  forgetSharedClock();
  reads.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  resetEnvCache();
});

it("the demo's now runs on from its anchor at real speed", () => {
  const setAt = new Date("2026-12-11T15:00:00Z");
  const v = { anchor: ANCHOR, setAt };
  expect(demoNowOf(v, setAt.getTime() + 90_000).toISOString()).toBe("2027-05-28T21:01:30.000Z");
  const clock = clockFrom({ anchor: ANCHOR, setAt: new Date() });
  expect(Math.abs(clock.now().getTime() - ANCHOR.getTime())).toBeLessThan(1000);
});

it("reads the database at most once per second per instance; a local set applies at once", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-11T15:00:00Z") });
  reads.mockResolvedValue({ clock_anchor: ANCHOR.toISOString(), clock_set_at: new Date() });
  await readSharedClock();
  await readSharedClock();
  expect(reads).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(SHARED_CLOCK_TTL_MS + 1);
  await readSharedClock();
  expect(reads).toHaveBeenCalledTimes(2);
  const later = { anchor: new Date("2027-06-01T12:00:00Z"), setAt: new Date() };
  rememberSharedClock(later);
  expect(await readSharedClock()).toBe(later);
  expect(reads).toHaveBeenCalledTimes(2);
});

it("no row (no live demo, or no fictional seed): no shared clock", async () => {
  reads.mockResolvedValue(null);
  expect(await sharedClock()).toBeNull();
});

it("outside demo mode it never reads", async () => {
  vi.stubEnv("FAMILIAS_DEMO", "0");
  resetEnvCache();
  expect(await sharedClock()).toBeNull();
  expect(reads).not.toHaveBeenCalled();
});
