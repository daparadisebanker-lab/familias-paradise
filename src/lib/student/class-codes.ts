import { randomInt } from "node:crypto";

import { AuthError } from "@/lib/auth/errors";
import { createSession, type IssuedSession } from "@/lib/auth/sessions";
import { hmacHex } from "@/lib/crypto";
import { asSystem, withActor, type Actor } from "@/lib/db";
import { log } from "@/lib/log";
import type { Clock } from "@/lib/ports/clock";

/**
 * E9-04: student sign-in suited to age. Global Secondary students sign in during tutor time
 * with a one-time code the tutor issues and shows on the tutor's own screen, one student at
 * a time. No password, no personal e-mail. (The foundation's code to the school e-mail
 * still works at /entrar for students who use it.)
 *
 * - 8 characters from an alphabet without look-alikes (23^8 ≈ 7.8 × 10^10), shown XXXX-XXXX.
 * - Stored as an HMAC digest only; 20 minutes; spent once; issuing a new code revokes the
 *   student's previous unused ones.
 * - Redemption is a sign-in step (asSystem), throttled school-wide on failed attempts.
 * - The session it opens lasts one class (3 hours), not the 30 days of an e-mail sign-in:
 *   classroom computers are shared.
 */
export const CLASS_CODE = {
  alphabet: "ACDEFHJKMNPRTUVWXY34679",
  length: 8,
  ttlMinutes: 20,
  sessionHours: 3,
  failedAttempts: { count: 30, windowMinutes: 15 },
} as const;

export function generateClassCode(): string {
  let out = "";
  for (let i = 0; i < CLASS_CODE.length; i += 1) {
    out += CLASS_CODE.alphabet[randomInt(0, CLASS_CODE.alphabet.length)];
  }
  return out;
}

/** "ACDE-FH34" for display. */
export function formatClassCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Uppercase, drop spaces and dashes; null when it cannot be a code. */
export function normaliseClassCode(raw: string): string | null {
  const v = raw.toUpperCase().replace(/[\s-]/g, "");
  if (v.length !== CLASS_CODE.length) return null;
  for (const ch of v) if (!CLASS_CODE.alphabet.includes(ch)) return null;
  return v;
}

const digest = (code: string) => hmacHex("auth-code", `class:${code}`);

export interface IssuedClassCode {
  studentId: string;
  name: string;
  code: string;
  expiresAt: Date;
}

export type TutorRef = Extract<Actor, { kind: "staff" }>;

/** The tutor's Global Secondary students with an account (who can receive a code). */
export async function authorsOfMySections(
  tutor: TutorRef,
): Promise<{ id: string; name: string; section: string; lastIssued: Date | null }[]> {
  return withActor(tutor, (tx) =>
    tx.query(
      `select st.id, st.first_name || ' ' || left(st.last_name, 1) || '.' as name, s.name as section,
              (select max(c.created_at) from public.student_class_codes c where c.student_id = st.id) as "lastIssued"
         from public.students st join public.sections s on s.id = st.section_id
        where st.id in (select app.my_tutored_author_ids())
        order by s.name, st.first_name`,
    ),
  );
}

/** Issue a fresh code for one student of the tutor's sections. RLS refuses anyone else. */
export async function issueClassCode(
  tutor: TutorRef,
  studentId: string,
  clock: Clock,
): Promise<IssuedClassCode> {
  const now = clock.now();
  const expiresAt = new Date(now.getTime() + CLASS_CODE.ttlMinutes * 60_000);
  const code = generateClassCode();
  return withActor(tutor, async (tx) => {
    const student = await tx.maybeOne<{ name: string }>(
      `select st.first_name || ' ' || left(st.last_name, 1) || '.' as name from public.students st
        where st.id = $1 and st.id in (select app.my_tutored_author_ids())`,
      [studentId],
    );
    if (!student) throw new Error("permission denied: not a student of this tutor");
    await tx.query(
      `update public.student_class_codes set revoked_at = $2
        where student_id = $1 and consumed_at is null and revoked_at is null`,
      [studentId, now],
    );
    await tx.query(
      `insert into public.student_class_codes (student_id, issued_by, code_hash, created_at, expires_at)
       values ($1, $2, $3, $4, $5)`,
      [studentId, tutor.id, digest(code), now, expiresAt],
    );
    return { studentId, name: student.name, code, expiresAt };
  });
}

/** Spend a code. Errors are AuthError codes with copy in AUTH_ERROR_COPY. */
export async function redeemClassCode(raw: string, clock: Clock): Promise<{ studentId: string }> {
  const now = clock.now();
  const code = normaliseClassCode(raw);
  const outcome = await asSystem("auth.class_code.verify", async (tx) => {
    const { count, windowMinutes } = CLASS_CODE.failedAttempts;
    const failed = await tx.one<{ n: number }>(
      `select count(*)::int as n from public.audit_log
        where action = 'student_code.failed' and at > $1::timestamptz - make_interval(mins => $2)`,
      [now, windowMinutes],
    );
    if (failed.n >= count) return { error: "rate_limited" as const };
    const fail = async (reason: string) => {
      await tx.query(
        `insert into public.audit_log (at, actor_kind, action, detail)
         values ($1, 'system', 'student_code.failed', jsonb_build_object('reason', $2::text))`,
        [now, reason],
      );
      return { error: "code_invalid" as const };
    };
    if (!code) return fail("format");
    const row = await tx.maybeOne<{
      id: string;
      student_id: string;
      expires_at: Date;
      consumed_at: Date | null;
      revoked_at: Date | null;
    }>(
      `select id, student_id, expires_at, consumed_at, revoked_at
         from public.student_class_codes where code_hash = $1 for update`,
      [digest(code)],
    );
    if (!row) return fail("unknown");
    if (row.consumed_at) return { error: "code_used" as const };
    if (row.revoked_at) return fail("revoked");
    if (row.expires_at <= now) return { error: "code_expired" as const };
    const eligible = await tx.maybeOne(
      `select 1 from public.students st
         join public.sections s on s.id = st.section_id and s.stage = 'global_secondary'
         join public.student_accounts sa on sa.student_id = st.id and sa.disabled_at is null
        where st.id = $1 and st.active`,
      [row.student_id],
    );
    if (!eligible) return fail("not_eligible");
    await tx.query("update public.student_class_codes set consumed_at = $2 where id = $1", [
      row.id,
      now,
    ]);
    return { studentId: row.student_id };
  });
  if ("error" in outcome && outcome.error) {
    log.info("auth.class_code.refused", { errorCode: outcome.error });
    throw new AuthError(outcome.error);
  }
  return outcome;
}

/** Redeem and open a one-class session. */
export async function signInWithClassCode(raw: string, clock: Clock): Promise<IssuedSession> {
  const { studentId } = await redeemClassCode(raw, clock);
  const session = await createSession({ kind: "student", id: studentId }, "code", clock);
  const expiresAt = new Date(clock.now().getTime() + CLASS_CODE.sessionHours * 3_600_000);
  const sessionId = session.actor.kind === "student" ? session.actor.sessionId : undefined;
  await asSystem("auth.class_code.session", (tx) =>
    tx.query("update public.sessions set expires_at = $2 where id = $1", [sessionId, expiresAt]),
  );
  return { ...session, expiresAt };
}
