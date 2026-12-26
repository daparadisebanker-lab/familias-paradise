/**
 * Live demo «view sessions» (v2 §6): two personas signed in at once in ONE browser — the
 * Docente window and the Familia window share a cookie jar — and on another device.
 *
 * The design, in one paragraph (docs/ARCHITECTURE.md §11a has the long form):
 * each view keeps its own cookie, `fp_view_docente` or `fp_view_familia`, whose value is an
 * ordinary session token (`createSession(…, "demo")`: a signed token naming a row in
 * `sessions`). In demo mode only, `src/proxy.ts` decides from the request path which view a
 * request belongs to (`/docente…` → docente; `/dev…`, `/api…`, `/_next…` → none; every
 * other page → familia, the family area's routes included, whatever they are called) and,
 * when that view's cookie is present, hands the request to the app with `fp_session` set to
 * that token (and without the per-browser time-travel cookie, so both views share the demo
 * clock). Nothing downstream changes: `getActor()` reads `fp_session`, `resolveSession`
 * checks the signature, the row, revocation and the staff role, RLS decides, the consent
 * step still runs, Next's server-action origin check still runs. Outside demo mode the proxy
 * never reads a view cookie, so a view cookie is inert: the browser is simply signed out.
 *
 * A view cookie is set only by `/dev/en-vivo/abrir`, from a short-lived link signed by the
 * server (`signViewLink`), so another site cannot sign a browser in (login CSRF) and the
 * link works on a phone (QR) with nothing set beforehand.
 *
 * This file is pure (no Next, no env) so the proxy and the tests can use it.
 */

export const LIVE_VIEWS = ["docente", "familia"] as const;
export type LiveView = (typeof LIVE_VIEWS)[number];

export const VIEW_COOKIE: Record<LiveView, string> = {
  docente: "fp_view_docente",
  familia: "fp_view_familia",
};

/**
 * Request header the proxy sets (and always clears first) when a request was mapped to a
 * view: the area layouts read it to show the demo bar and to poll as that view.
 */
export const LIVE_VIEW_HEADER = "x-fp-live-view";

/** The query parameter a client adds to `/api/cambios` to say which view polls. */
export const VIEW_PARAM = "vista";

/** The app's session cookie (AUTH_POLICY.cookie) and the per-browser time-travel cookie. */
const SESSION_COOKIE = "fp_session";
const TIME_TRAVEL_COOKIE = "fp_demo_now";

/**
 * Which view a request belongs to. `search` matters only for `/api/cambios`, which both
 * views poll: there the client names its view (`?vista=`), choosing between two cookies the
 * browser already holds.
 */
export function viewOfRequest(pathname: string, search = ""): LiveView | null {
  if (pathname === "/api/cambios") {
    const v = new URLSearchParams(search).get(VIEW_PARAM);
    return v === "docente" || v === "familia" ? v : null;
  }
  if (/^\/(dev|api|_next|media)(\/|$)/.test(pathname)) return null;
  if (pathname === "/docente" || pathname.startsWith("/docente/")) return "docente";
  // Students sign in only in Global Secondary; the live demo has no student view.
  if (pathname === "/estudiante" || pathname.startsWith("/estudiante/")) return null;
  // Neither the school's office nor Honest's staff has a view: they keep the browser's session.
  if (pathname === "/honest" || pathname.startsWith("/honest/")) return null;
  // Access pages keep the browser's own session.
  if (/^\/(entrar|e|clase|offline)(\/|$)/.test(pathname)) return null;
  return "familia";
}

/** Parse a Cookie header into ordered [name, value] pairs (values kept as sent). */
export function parseCookieHeader(header: string | null): [string, string][] {
  if (!header) return [];
  return header
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const i = part.indexOf("=");
      return i < 0 ? [part, ""] : [part.slice(0, i), part.slice(i + 1)];
    });
}

/**
 * The Cookie header the app should see for a request of `view`: `fp_session` replaced by
 * the view's token, the time-travel cookie dropped, the view cookies themselves dropped
 * (the app never needs them). Null when there is nothing to change (no view, or no cookie
 * for it): the request goes on exactly as the browser sent it.
 */
export function mapViewCookies(header: string | null, view: LiveView | null): string | null {
  if (!view) return null;
  const pairs = parseCookieHeader(header);
  const token = pairs.find(([n]) => n === VIEW_COOKIE[view])?.[1];
  if (!token || !/^[\w.-]{20,2048}$/.test(token)) return null;
  const drop = new Set<string>([SESSION_COOKIE, TIME_TRAVEL_COOKIE, ...Object.values(VIEW_COOKIE)]);
  const kept = pairs.filter(([n]) => !drop.has(n));
  return [...kept, [SESSION_COOKIE, token]].map(([n, v]) => `${n}=${v}`).join("; ");
}
