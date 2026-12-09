import { randomUUID } from "node:crypto";

import { z } from "zod";

import { hmacHex, randomDigits, safeEqualHex } from "@/lib/crypto";
import { asSystem, type Tx } from "@/lib/db";
import type { Channel, SubjectKind } from "@/lib/domain/enums";
import { log } from "@/lib/log";
import type { Clock } from "@/lib/ports/clock";
import type { Messenger } from "@/lib/ports/messenger";

import { AuthError } from "./errors";
import { AUTH_POLICY } from "./policy";
import type { Subject } from "./sessions";

/**
 * One-time sign-in codes (E1-04, E1-05). No passwords. The person types the phone number or
 * e-mail the school has on file; if it matches, a 6-digit code goes there through the
 * Messenger port. Codes are stored as HMAC digests, expire, allow a few attempts and are
 * rate-limited per destination and per person. The response never reveals whether the
 * address exists.
 */
export const identifierSchema = z
  .string()
  .trim()
  .min(5)
  .max(200)
  .transform((raw, ctx) => {
    if (raw.includes("@")) {
      const email = raw.toLowerCase();
      if (!z.email().safeParse(email).success) {
        ctx.addIssue({ code: "custom", message: "Revise el correo." });
        return z.NEVER;
      }
      return { channel: "email" as Channel, value: email };
    }
    const digits = raw.replace(/[\s().-]/g, "");
    // Peruvian mobiles: 9 digits starting with 9; accept +51 / 51 prefixes.
    const e164 = /^\+[1-9]\d{7,14}$/.test(digits)
      ? digits
      : /^9\d{8}$/.test(digits)
        ? `+51${digits}`
        : /^51 ?9\d{8}$/.test(digits)
          ? `+${digits}`
          : null;
    if (!e164) {
      ctx.addIssue({ code: "custom", message: "Revise el número: nueve dígitos, empieza con 9." });
      return z.NEVER;
    }
    return { channel: "whatsapp" as Channel, value: e164 };
  });
export type Identifier = z.output<typeof identifierSchema>;

export interface IssueResult {
  /** Opaque id for the verification step. Returned even when nothing was sent. */
  challengeId: string;
  /** Masked destination for the confirmation copy ("+51 9•• ••• •48"). */
  destinationHint: string;
}

export function maskDestination(id: Identifier): string {
  if (id.channel === "email") {
    const [user, domain] = id.value.split("@");
    return `${user?.slice(0, 1) ?? ""}•••@${domain ?? ""}`;
  }
  const v = id.value;
  return `${v.slice(0, 3)} ${v.slice(3, 4)}•• ••• •${v.slice(-2)}`;
}

async function findSubject(tx: Tx, id: Identifier): Promise<Subject | null> {
  if (id.channel === "email") {
    const row = await tx.maybeOne<{ kind: SubjectKind; id: string }>(
      `select 'staff'::text as kind, sp.staff_id as id from public.staff_private sp
         join public.staff s on s.id = sp.staff_id and s.active
        where lower(sp.email) = $1
       union all
       select 'guardian', gc.guardian_id from public.guardian_contacts gc where lower(gc.email) = $1
       union all
       select 'student', sa.student_id from public.student_accounts sa
         join public.students st on st.id = sa.student_id and st.active
        where lower(sa.email) = $1 and sa.disabled_at is null
       limit 1`,
      [id.value],
    );
    return row ? { kind: row.kind, id: row.id } : null;
  }
  const row = await tx.maybeOne<{ id: string }>(
    "select guardian_id as id from public.guardian_contacts where phone_e164 = $1",
    [id.value],
  );
  return row ? { kind: "guardian", id: row.id } : null;
}

function codeDigest(challengeId: string, code: string): string {
  return hmacHex("auth-code", `${challengeId}:${code}`);
}

export async function issueSignInCode(
  rawIdentifier: string,
  deps: { clock: Clock; messenger: Messenger },
): Promise<IssueResult> {
  const id = identifierSchema.parse(rawIdentifier);
  const now = deps.clock.now();
  const destinationHash = hmacHex("destination", `${id.channel}:${id.value}`);
  const challengeId = randomUUID();
  const hint = maskDestination(id);

  await asSystem("auth.code.issue", async (tx) => {
    const { burst, daily } = AUTH_POLICY.code;
    // One issue at a time per destination, so parallel requests cannot all pass the count.
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [`auth-code:${destinationHash}`]);
    const counts = await tx.one<{ burst: number; daily: number }>(
      `select count(*) filter (where created_at > $2::timestamptz - make_interval(mins => $3))::int as burst,
              count(*) filter (where created_at > $2::timestamptz - make_interval(mins => $4))::int as daily
         from public.auth_codes where destination_hash = $1`,
      [destinationHash, now, burst.windowMinutes, daily.windowMinutes],
    );
    if (counts.burst >= burst.count || counts.daily >= daily.count) {
      throw new AuthError("rate_limited");
    }

    // Unknown destinations get the same treatment (a row, a random code, the same reply)
    // so neither the response nor the rate limit reveals whether an address exists.
    const subject = await findSubject(tx, id);
    const code = randomDigits(AUTH_POLICY.code.length);
    await tx.query(
      `insert into public.auth_codes
         (id, subject_kind, subject_id, channel, destination_hash, code_hash, created_at, expires_at, max_attempts)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        challengeId,
        subject?.kind ?? null,
        subject?.id ?? null,
        id.channel,
        destinationHash,
        codeDigest(challengeId, code),
        now,
        new Date(now.getTime() + AUTH_POLICY.code.ttlMinutes * 60_000),
        AUTH_POLICY.code.maxAttempts,
      ],
    );
    if (!subject) {
      log.info("auth.code.unknown_destination", { channel: id.channel });
      return;
    }
    await deps.messenger.send(
      {
        channel: id.channel,
        to: id.value,
        template: "codigo_acceso",
        variables: { code, minutes: String(AUTH_POLICY.code.ttlMinutes) },
        idempotencyKey: `auth-code:${challengeId}`,
      },
      tx,
    );
  });
  return { challengeId, destinationHint: hint };
}

/**
 * Check a code. Wrong codes count against the attempt limit (the increment is committed
 * even though the call throws). Success consumes the code and returns the person.
 */
export async function verifySignInCode(
  input: { challengeId: string; code: string },
  deps: { clock: Clock },
): Promise<Subject> {
  const challengeId = z.uuid().safeParse(input.challengeId);
  const code = z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .safeParse(input.code);
  if (!challengeId.success || !code.success) throw new AuthError("code_invalid");
  const now = deps.clock.now();

  const outcome = await asSystem("auth.code.verify", async (tx) => {
    const row = await tx.maybeOne<{
      subject_kind: SubjectKind | null;
      subject_id: string | null;
      code_hash: string;
      expires_at: Date;
      attempts: number;
      max_attempts: number;
      consumed_at: Date | null;
    }>(
      `select subject_kind, subject_id, code_hash, expires_at, attempts, max_attempts, consumed_at
         from public.auth_codes where id = $1 for update`,
      [challengeId.data],
    );
    if (!row) return { error: "code_invalid" as const };
    if (row.consumed_at) return { error: "code_used" as const };
    if (row.attempts >= row.max_attempts) return { error: "code_locked" as const };
    if (row.expires_at <= now) return { error: "code_expired" as const };
    if (
      !row.subject_kind ||
      !row.subject_id ||
      !safeEqualHex(row.code_hash, codeDigest(challengeId.data, code.data))
    ) {
      const next = row.attempts + 1;
      await tx.query("update public.auth_codes set attempts = $2 where id = $1", [
        challengeId.data,
        next,
      ]);
      return {
        error: next >= row.max_attempts ? ("code_locked" as const) : ("code_invalid" as const),
      };
    }
    await tx.query(
      "update public.auth_codes set consumed_at = $2, attempts = attempts + 1 where id = $1",
      [challengeId.data, now],
    );
    return { subject: { kind: row.subject_kind, id: row.subject_id } satisfies Subject };
  });
  if ("error" in outcome && outcome.error) throw new AuthError(outcome.error);
  return outcome.subject;
}
