import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const cookies = vi.fn();
vi.mock("next/headers", () => ({ cookies: () => cookies() }));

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
