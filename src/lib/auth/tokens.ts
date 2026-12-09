import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";

import { deriveKey } from "@/lib/crypto";
import { STAFF_ROLES, type SignedInActor } from "@/lib/db";

/**
 * The session cookie holds a short signed token (HS256): session id, subject, kind and
 * staff role. The sessions table is the source of truth for revocation; the token only
 * saves a lookup to find which row to check.
 */
const claimsSchema = z.object({
  sid: z.uuid(),
  sub: z.uuid(),
  kind: z.enum(["guardian", "staff", "student"]),
  role: z.enum(STAFF_ROLES).optional(),
});
export type SessionClaims = z.infer<typeof claimsSchema>;

const ISSUER = "familias-paradise";
const AUDIENCE = "familias-paradise:session";

export async function signSessionToken(claims: SessionClaims, expiresAt: Date): Promise<string> {
  return new SignJWT({ kind: claims.kind, role: claims.role, sid: claims.sid })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(deriveKey("session"));
}

export async function verifySessionToken(token: string, now: Date): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, deriveKey("session"), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
      currentDate: now,
    });
    const parsed = claimsSchema.safeParse({ ...payload, sub: payload.sub });
    if (!parsed.success) return null;
    if (parsed.data.kind === "staff" && !parsed.data.role) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function actorFromClaims(c: SessionClaims): SignedInActor {
  if (c.kind === "staff") return { kind: "staff", id: c.sub, role: c.role!, sessionId: c.sid };
  return { kind: c.kind, id: c.sub, sessionId: c.sid };
}
