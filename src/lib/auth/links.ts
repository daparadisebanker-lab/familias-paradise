import { z } from "zod";

import { hmacHex, randomToken } from "@/lib/crypto";
import { asSystem, type Tx } from "@/lib/db";
import type { Clock } from "@/lib/ports/clock";

import { AuthError } from "./errors";
import { AUTH_POLICY } from "./policy";

/**
 * Signed access links (E5-04): one guardian, single use, expiring. The token is 256 bits of
 * randomness; only its HMAC digest is stored. Exchanging it at /e/[token] starts a session.
 */
export interface IssuedLink {
  token: string;
  /** Path to send in the message; prefix with APP_URL. */
  path: string;
  expiresAt: Date;
}

export async function issueAccessLink(
  input: { guardianId: string; windowId?: string | null; ttlDays?: number },
  deps: { clock: Clock },
): Promise<IssuedLink> {
  const now = deps.clock.now();
  const link = await asSystem("auth.link.issue", (tx) => insertAccessLink(tx, { ...input, now }));
  return { token: link.token, path: link.path, expiresAt: link.expiresAt };
}

/**
 * Issue a link inside a caller's system transaction (the delivery job issues one per
 * message in the same transaction that claims it).
 */
export async function insertAccessLink(
  tx: Tx,
  input: { guardianId: string; windowId?: string | null; ttlDays?: number; now: Date },
): Promise<IssuedLink & { id: string }> {
  const token = randomToken(32);
  const expiresAt = new Date(
    input.now.getTime() + (input.ttlDays ?? AUTH_POLICY.link.ttlDays) * 86_400_000,
  );
  const row = await tx.one<{ id: string }>(
    `insert into public.access_links (guardian_id, token_hash, window_id, created_at, expires_at)
     values ($1, $2, $3, $4, $5) returning id`,
    [input.guardianId, hmacHex("access-link", token), input.windowId ?? null, input.now, expiresAt],
  );
  return { id: row.id, token, path: `/e/${token}`, expiresAt };
}

export interface ExchangedLink {
  guardianId: string;
  /** Where to land: the window if the guardian may see it, otherwise the family home. */
  windowId: string | null;
}

export const accessTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export async function exchangeAccessLink(
  rawToken: string,
  deps: { clock: Clock },
): Promise<ExchangedLink> {
  const parsed = accessTokenSchema.safeParse(rawToken);
  if (!parsed.success) throw new AuthError("link_invalid");
  const now = deps.clock.now();

  const outcome = await asSystem("auth.link.exchange", async (tx) => {
    const link = await tx.maybeOne<{
      id: string;
      guardian_id: string;
      window_id: string | null;
      expires_at: Date;
      used_at: Date | null;
      revoked_at: Date | null;
    }>(
      `select id, guardian_id, window_id, expires_at, used_at, revoked_at
         from public.access_links where token_hash = $1 for update`,
      [hmacHex("access-link", parsed.data)],
    );
    if (!link || link.revoked_at) return { error: "link_invalid" as const };
    if (link.used_at) return { error: "link_used" as const };
    if (link.expires_at <= now) return { error: "link_expired" as const };

    // Guardian access requires office verification of at least one child (E1-06).
    const verified = await tx.maybeOne(
      `select 1 from public.guardian_students
        where guardian_id = $1 and verified_at is not null and revoked_at is null limit 1`,
      [link.guardian_id],
    );
    if (!verified) return { error: "not_verified" as const };

    await tx.query("update public.access_links set used_at = $2 where id = $1", [link.id, now]);
    let windowId: string | null = null;
    if (link.window_id) {
      const visible = await tx.maybeOne(
        `select 1 from public.windows w
           join public.guardian_students gs on gs.student_id = w.student_id
          where w.id = $1 and gs.guardian_id = $2 and gs.verified_at is not null and gs.revoked_at is null`,
        [link.window_id, link.guardian_id],
      );
      windowId = visible ? link.window_id : null;
    }
    return { guardianId: link.guardian_id, windowId };
  });
  if ("error" in outcome && outcome.error) throw new AuthError(outcome.error);
  return outcome;
}
