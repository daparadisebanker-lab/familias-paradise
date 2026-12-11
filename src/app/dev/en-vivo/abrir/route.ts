import { NextResponse } from "next/server";

import { AuthError } from "@/lib/auth/errors";
import { createSession } from "@/lib/auth/sessions";
import { verifyViewLink } from "@/lib/demo/link";
import { VIEW_COOKIE, viewOfRequest } from "@/lib/demo/views";
import { isDemo } from "@/lib/env";
import { requestClock } from "@/lib/request-clock";

export const dynamic = "force-dynamic";

const notFound = () =>
  new NextResponse("Not Found", { status: 404, headers: { "content-type": "text/plain" } });

/**
 * GET /dev/en-vivo/abrir?t=<signed view link> — open one view of the live demo in this
 * browser (a window on the laptop, or a phone that scanned the QR code). Demo mode only
 * (the proxy 404s /dev first). The link names the persona, the view and the landing page,
 * and is signed by this server (src/lib/demo/link.ts); the session is an ordinary demo
 * session (same refusals as the persona switcher: an unverified guardian gets none), kept
 * in the view's own cookie so the other view in this browser stays signed in
 * (src/lib/demo/views.ts). `fp_session` is not touched.
 */
export async function GET(request: Request) {
  if (!isDemo()) return notFound();
  const url = new URL(request.url);
  const link = await verifyViewLink(url.searchParams.get("t") ?? "");
  if (!link) return notFound();
  // The landing page must belong to the view (so the right cookie carries the session), and
  // the persona to the view's side: staff on Docente, a guardian on Familia.
  const landing = new URL(link.next, url);
  if (viewOfRequest(landing.pathname, landing.search) !== link.view) return notFound();
  if ((link.view === "docente") !== (link.kind === "staff")) return notFound();
  let session;
  try {
    session = await createSession({ kind: link.kind, id: link.sub }, "demo", await requestClock());
  } catch (error) {
    if (error instanceof AuthError) return notFound();
    throw error;
  }
  // A relative Location: the same host the browser used (laptop or phone, any address).
  const response = new NextResponse(null, { status: 303, headers: { Location: link.next } });
  response.cookies.set(VIEW_COOKIE[link.view], session.token, {
    httpOnly: true,
    // Secure whenever the browser came over HTTPS (any deployment). A local `next start`
    // reached from a phone over the network is plain HTTP, where a Secure cookie is dropped.
    secure: url.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
    sameSite: "lax",
    path: "/",
    expires: session.expiresAt,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
