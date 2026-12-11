import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { signViewLink, verifyViewLink, VIEW_LINK_TTL_SECONDS } from "@/lib/demo/link";
import {
  LIVE_VIEW_HEADER,
  mapViewCookies,
  parseCookieHeader,
  VIEW_COOKIE,
  viewOfRequest,
} from "@/lib/demo/views";
import { resetEnvCache } from "@/lib/env";
import { proxy } from "@/proxy";

/**
 * The live demo's view sessions (src/lib/demo/views.ts, src/proxy.ts): in demo mode a
 * request of the Docente or the Familia view reaches the app with that view's session as
 * `fp_session`; outside demo mode the view cookies are never read and nothing changes.
 */
const TOKEN_D = "eyJhbGciOiJIUzI1NiJ9.docente-session-token.signature-aaaaaaaa";
const TOKEN_F = "eyJhbGciOiJIUzI1NiJ9.familia-session-token.signature-bbbbbbbb";
const COOKIES = `fp_session=own-session-token-cccccccccccc; fp_demo_now=x; ${VIEW_COOKIE.docente}=${TOKEN_D}; ${VIEW_COOKIE.familia}=${TOKEN_F}; other=1`;

function demo(on: boolean) {
  vi.stubEnv("FAMILIAS_DEMO", on ? "1" : "0");
  resetEnvCache();
}
afterEach(() => {
  vi.unstubAllEnvs();
  resetEnvCache();
});

/** The request headers the app sees after the proxy (Next.js override headers). */
function forwarded(res: Response) {
  const get = (name: string) => res.headers.get(`x-middleware-request-${name}`);
  return { cookie: get("cookie"), view: get(LIVE_VIEW_HEADER) };
}

const req = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(new URL(path, "http://localhost:3100"), { headers });

describe("viewOfRequest", () => {
  it("staff pages are Docente, family pages Familia, tools and access pages neither", () => {
    expect(viewOfRequest("/docente/revision")).toBe("docente");
    expect(viewOfRequest("/docente")).toBe("docente");
    expect(viewOfRequest("/")).toBe("familia");
    expect(viewOfRequest("/aprendizajes/x")).toBe("familia");
    expect(viewOfRequest("/cuenta")).toBe("familia");
    for (const p of ["/dev", "/dev/en-vivo/abrir", "/api/x", "/_next/data", "/media/a"])
      expect(viewOfRequest(p)).toBeNull();
    for (const p of ["/estudiante", "/entrar", "/e/abc", "/clase/1", "/offline"])
      expect(viewOfRequest(p)).toBeNull();
    // `/docentes` is not `/docente`.
    expect(viewOfRequest("/docentes")).toBe("familia");
  });

  it("the feed belongs to the view the poller names, and to none otherwise", () => {
    expect(viewOfRequest("/api/cambios", "?vista=docente&desde=1")).toBe("docente");
    expect(viewOfRequest("/api/cambios", "?vista=familia")).toBe("familia");
    expect(viewOfRequest("/api/cambios", "?vista=admin")).toBeNull();
    expect(viewOfRequest("/api/cambios", "")).toBeNull();
  });
});

describe("mapViewCookies", () => {
  it("replaces fp_session with the view's token and drops the view and time-travel cookies", () => {
    const mapped = mapViewCookies(COOKIES, "familia")!;
    const pairs = parseCookieHeader(mapped);
    expect(pairs.filter(([n]) => n === "fp_session")).toEqual([["fp_session", TOKEN_F]]);
    expect(pairs.map(([n]) => n).sort()).toEqual(["fp_session", "other"]);
    expect(parseCookieHeader(mapViewCookies(COOKIES, "docente"))).toContainEqual([
      "fp_session",
      TOKEN_D,
    ]);
  });

  it("changes nothing without a view, without its cookie, or with a malformed token", () => {
    expect(mapViewCookies(COOKIES, null)).toBeNull();
    expect(mapViewCookies("fp_session=abc", "familia")).toBeNull();
    expect(mapViewCookies(`${VIEW_COOKIE.familia}=bad token;`, "familia")).toBeNull();
    expect(mapViewCookies(`${VIEW_COOKIE.familia}=short`, "familia")).toBeNull();
  });
});

describe("the proxy", () => {
  it("demo mode: a family page gets the Familia session and the view header", () => {
    demo(true);
    const out = forwarded(proxy(req("/aprendizajes/x", { cookie: COOKIES })));
    expect(parseCookieHeader(out.cookie)).toContainEqual(["fp_session", TOKEN_F]);
    expect(out.view).toBe("familia");
    const staff = forwarded(proxy(req("/docente/panel", { cookie: COOKIES })));
    expect(parseCookieHeader(staff.cookie)).toContainEqual(["fp_session", TOKEN_D]);
    expect(staff.view).toBe("docente");
  });

  it("outside demo mode the view cookies are inert and the browser's header is dropped", () => {
    demo(false);
    for (const path of ["/", "/docente/panel", "/api/cambios?vista=familia"]) {
      const res = proxy(req(path, { cookie: COOKIES, [LIVE_VIEW_HEADER]: "familia" }));
      const out = forwarded(res);
      expect(out.cookie).toBe(COOKIES);
      expect(out.view).toBeNull();
    }
  });

  it("never trusts a view header sent by the browser, demo or not", () => {
    demo(true);
    const out = forwarded(proxy(req("/", { [LIVE_VIEW_HEADER]: "docente" })));
    expect(out.view).toBeNull();
  });

  it("framing: same-origin only in demo mode, never otherwise", () => {
    demo(false);
    const off = proxy(req("/"));
    expect(off.headers.get("content-security-policy")).toMatch(/frame-ancestors 'none'/);
    expect(off.headers.get("x-frame-options")).toBeNull(); // next.config.ts sends DENY
    demo(true);
    const on = proxy(req("/"));
    expect(on.headers.get("content-security-policy")).toMatch(/frame-ancestors 'self'/);
    expect(on.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });

  it("/dev, the live demo's routes included, is a 404 outside demo mode", () => {
    demo(false);
    for (const path of ["/dev/en-vivo", "/dev/en-vivo/abrir?t=x", "/dev/en-vivo/lado-a-lado"])
      expect(proxy(req(path)).status).toBe(404);
  });
});

describe("signed view links", () => {
  const link = {
    view: "familia" as const,
    kind: "guardian" as const,
    sub: "1b0e5a4e-1111-4111-8111-111111111111",
    next: "/",
  };

  it("round-trips, and expires", async () => {
    const now = new Date("2027-05-27T15:00:00Z");
    const token = await signViewLink(link, now);
    expect(await verifyViewLink(token, now)).toEqual(link);
    const late = new Date(now.getTime() + (VIEW_LINK_TTL_SECONDS + 5) * 1000);
    expect(await verifyViewLink(token, late)).toBeNull();
  });

  it("refuses a tampered token, a foreign one, and an off-site landing", async () => {
    const token = await signViewLink(link);
    const [h, p, s] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(p!, "base64url").toString()), view: "docente" }),
    ).toString("base64url");
    expect(await verifyViewLink(`${h}.${forged}.${s}`)).toBeNull();
    expect(await verifyViewLink("not-a-token")).toBeNull();
    await expect(signViewLink({ ...link, next: "//evil.example" })).rejects.toThrow();
    await expect(signViewLink({ ...link, next: "https://evil.example" })).rejects.toThrow();
  });
});

it("outside demo mode a production page keeps upgrade-insecure-requests", () => {
  vi.stubEnv("FAMILIAS_DEMO", "0");
  vi.stubEnv("NODE_ENV", "production");
  resetEnvCache();
  const csp = proxy(req("/")).headers.get("content-security-policy") ?? "";
  expect(csp).toMatch(/upgrade-insecure-requests/);
  expect(csp).toMatch(/frame-ancestors 'none'/);
});
