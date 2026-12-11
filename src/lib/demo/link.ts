import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";

import { deriveKey } from "@/lib/crypto";

import { LIVE_VIEWS, type LiveView } from "./views";

/**
 * The link that opens one view of the live demo (`/dev/en-vivo/abrir?t=…`): who to sign in
 * as, in which view, and where to land. Signed with its own key (purpose `demo-view`), so
 * only this server mints one: a page elsewhere cannot sign a browser in. Short-lived, but
 * long enough for a presenter to open /dev/en-vivo, set up, and click (or scan) later.
 * `/dev/en-vivo/abrir` accepts it only in demo mode (the proxy and the route both check).
 */
export const VIEW_LINK_TTL_SECONDS = 4 * 60 * 60;

const ISSUER = "familias-paradise";
const AUDIENCE = "familias-paradise:demo-view";

/** A same-site path only (never "//host" or a scheme). */
const samePath = z.string().regex(/^\/(?![/\\])[\w\-/?=&.%]*$/);

const claims = z.object({
  view: z.enum(LIVE_VIEWS),
  kind: z.enum(["guardian", "staff"]),
  sub: z.uuid(),
  next: samePath,
});
export type ViewLink = z.infer<typeof claims>;

export async function signViewLink(link: ViewLink, now = new Date()): Promise<string> {
  const v = claims.parse(link);
  const iat = Math.floor(now.getTime() / 1000);
  return new SignJWT({ view: v.view, kind: v.kind, next: v.next })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(v.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(iat + VIEW_LINK_TTL_SECONDS)
    .sign(deriveKey("demo-view"));
}

export async function verifyViewLink(token: string, now = new Date()): Promise<ViewLink | null> {
  try {
    const { payload } = await jwtVerify(token, deriveKey("demo-view"), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
      currentDate: now,
    });
    const parsed = claims.safeParse(payload);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function isLiveView(v: unknown): v is LiveView {
  return v === "docente" || v === "familia";
}
