import { NextResponse, type NextRequest } from "next/server";

import { LIVE_VIEW_HEADER, mapViewCookies, viewOfRequest } from "@/lib/demo/views";
import { isDemo } from "@/lib/env";

/**
 * Runs before every page request (Node.js runtime):
 *  - /dev/* is a hard 404 unless demo mode is on (the /dev layout checks again);
 *  - a per-request CSP nonce for scripts (read in the root layout from `x-nonce`);
 *  - demo mode only, the live demo's view sessions (src/lib/demo/views.ts): a request of
 *    the Docente or the Familia view reaches the app signed in as that view's persona, and
 *    the app's own pages may frame each other (`/dev/en-vivo/lado-a-lado`). Outside demo
 *    mode neither happens: view cookies are never read and framing stays 'none'.
 * Static security headers (noindex, referrer policy, framing) are in next.config.ts.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const demo = isDemo();
  if ((pathname === "/dev" || pathname.startsWith("/dev/")) && !demo) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain" },
    });
  }

  const headers = new Headers(request.headers);
  // Set here, never taken from the browser: which live view this request belongs to.
  headers.delete(LIVE_VIEW_HEADER);
  if (demo) {
    const view = viewOfRequest(pathname, search);
    const mapped = mapViewCookies(request.headers.get("cookie"), view);
    if (view && mapped !== null) {
      headers.set("cookie", mapped);
      headers.set(LIVE_VIEW_HEADER, view);
    }
  }
  if (pathname.startsWith("/api/")) return NextResponse.next({ request: { headers } });

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // React style attributes (window height, grid columns) need inline styles.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    // Demo mode: the single-screen fallback frames the app's own pages. Never in production.
    demo ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
    // Demo mode: a phone opens the laptop's local server over plain HTTP (the live demo).
    ...(dev || demo ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  if (demo) response.headers.set("X-Frame-Options", "SAMEORIGIN");
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api/|_next/static|_next/image|media/|favicon.ico|icon.svg|sw.js).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    // The live demo's views (demo mode only; inert otherwise): their prefetches must reach
    // the app as the same persona as their navigations, and both views poll the feed.
    {
      source: "/((?!api/|_next/static|_next/image|media/|favicon.ico|icon.svg|sw.js).*)",
      has: [{ type: "cookie", key: "fp_view_docente" }],
    },
    {
      source: "/((?!api/|_next/static|_next/image|media/|favicon.ico|icon.svg|sw.js).*)",
      has: [{ type: "cookie", key: "fp_view_familia" }],
    },
    "/api/cambios",
  ],
};
