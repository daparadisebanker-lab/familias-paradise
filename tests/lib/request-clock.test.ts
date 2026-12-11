import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const cookies = vi.fn();
vi.mock("next/headers", () => ({ cookies: () => cookies() }));
// The live demo's shared clock (a database read): none set, unless a test says so.
const sharedClock = vi.fn(async () => null as null | { now: () => Date });
vi.mock("@/lib/demo/clock", () => ({ sharedClock: () => sharedClock() }));

const { resetEnvCache } = await import("@/lib/env");
const { getClock } = await import("@/lib/ports");
const { encodeTimeTravel, requestClock, TIME_TRAVEL_COOKIE } = await import("@/lib/request-clock");

beforeEach(() => {
  vi.stubEnv("FAMILIAS_DEMO", "1");
  resetEnvCache();
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetEnvCache();
  cookies.mockReset();
  sharedClock.mockReset();
  sharedClock.mockImplementation(async () => null);
});

it("demo mode: the time-travel cookie moves this browser's clock", async () => {
  const value = encodeTimeTravel("2027-05-28T21:00:00Z", Date.now());
  cookies.mockResolvedValue({
    get: (name: string) => (name === TIME_TRAVEL_COOKIE ? { value } : undefined),
  });
  const now = (await requestClock()).now();
  expect(Math.abs(now.getTime() - Date.parse("2027-05-28T21:00:00Z"))).toBeLessThan(5_000);
});

it("a render left running after its response closed falls back to the process clock", async () => {
  cookies.mockRejectedValue(
    new Error("Route /docente/revision used `cookies()` inside `after()` while rendering."),
  );
  expect(await requestClock()).toBe(getClock());
});

it("any other cookies() failure still fails", async () => {
  cookies.mockRejectedValue(new Error("boom"));
  await expect(requestClock()).rejects.toThrow("boom");
});

it("outside demo mode the cookie is never read", async () => {
  vi.stubEnv("FAMILIAS_DEMO", "0");
  resetEnvCache();
  expect(await requestClock()).toBe(getClock());
  expect(cookies).not.toHaveBeenCalled();
});

it("demo mode: the live demo's shared clock applies when this browser has not travelled", async () => {
  cookies.mockResolvedValue({ get: () => undefined });
  const shared = { now: () => new Date("2027-05-28T21:00:00Z") };
  sharedClock.mockImplementation(async () => shared);
  expect(await requestClock()).toBe(shared);
});

it("demo mode: this browser's time travel wins over the shared clock", async () => {
  const value = encodeTimeTravel("2027-05-31T12:00:00Z", Date.now());
  cookies.mockResolvedValue({
    get: (name: string) => (name === TIME_TRAVEL_COOKIE ? { value } : undefined),
  });
  sharedClock.mockImplementation(async () => ({ now: () => new Date(0) }));
  const now = (await requestClock()).now();
  expect(Math.abs(now.getTime() - Date.parse("2027-05-31T12:00:00Z"))).toBeLessThan(5_000);
});

it("outside demo mode the shared clock is never read", async () => {
  vi.stubEnv("FAMILIAS_DEMO", "0");
  resetEnvCache();
  await requestClock();
  expect(sharedClock).not.toHaveBeenCalled();
});
