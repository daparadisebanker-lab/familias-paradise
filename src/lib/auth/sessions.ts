import { randomUUID } from "node:crypto";

import { asSystem, withActor, type SignedInActor, type StaffRole } from "@/lib/db";
import type { SubjectKind } from "@/lib/domain/enums";
import type { Clock } from "@/lib/ports/clock";

import { AuthError } from "./errors";
import { AUTH_POLICY } from "./policy";
import { actorFromClaims, signSessionToken, verifySessionToken } from "./tokens";

/**
 * Session primitives, independent of Next.js (cookies are handled in ./cookies.ts) so they
 * can be tested directly. A session is a row in `sessions` plus a signed token naming it.
 */
export interface Subject {
  kind: SubjectKind;
  id: string;
}

export interface IssuedSession {
  token: string;
  expiresAt: Date;
  actor: SignedInActor;
}

export async function createSession(
  subject: Subject,
  via: "code" | "link" | "demo",
  clock: Clock,
): Promise<IssuedSession> {
  const now = clock.now();
  const expiresAt = new Date(now.getTime() + AUTH_POLICY.sessionDays[subject.kind] * 86_400_000);
  const sid = randomUUID();
  const role = await asSystem("auth.session.create", async (tx) => {
    let staffRole: StaffRole | undefined;
    if (subject.kind === "staff") {
      const staff = await tx.maybeOne<{ role: StaffRole; active: boolean }>(
        "select role, active from public.staff where id = $1",
        [subject.id],
      );
      if (!staff?.active) throw new AuthError("session_invalid");
      staffRole = staff.role;
    }
    if (subject.kind === "guardian") {
      // Guardian access requires office verification of at least one child (E1-06).
      const verified = await tx.maybeOne(
        `select 1 from public.guardian_students
          where guardian_id = $1 and verified_at is not null and revoked_at is null limit 1`,
        [subject.id],
      );
      if (!verified) throw new AuthError("not_verified");
    }
    if (subject.kind === "student") {
      const student = await tx.maybeOne(
        `select 1 from public.students st join public.student_accounts sa on sa.student_id = st.id
          where st.id = $1 and st.active and sa.disabled_at is null`,
        [subject.id],
      );
      if (!student) throw new AuthError("session_invalid");
    }
    await tx.query(
      `insert into public.sessions (id, subject_kind, subject_id, created_via, created_at, expires_at)
       values ($1, $2, $3, $4, $5, $6)`,
      [sid, subject.kind, subject.id, via, now, expiresAt],
    );
    await tx.query(
      `insert into public.audit_log (actor_kind, actor_id, action, entity, entity_id, detail)
       values ($1, $2, 'session.create', 'sessions', $3, jsonb_build_object('via', $4::text))`,
      [subject.kind, subject.id, sid, via],
    );
    return staffRole;
  });
  const claims = { sid, sub: subject.id, kind: subject.kind, role };
  return {
    token: await signSessionToken(claims, expiresAt),
    expiresAt,
    actor: actorFromClaims(claims),
  };
}

/**
 * Resolve a token to an actor, or null. Checks the signature, then — under the actor's own
 * row-level security — that the session row is live and the person is still active with
 * the same role.
 */
export async function resolveSession(
  token: string | undefined,
  clock: Clock,
): Promise<SignedInActor | null> {
  if (!token) return null;
  const now = clock.now();
  const claims = await verifySessionToken(token, now);
  if (!claims) return null;
  const actor = actorFromClaims(claims);
  const ok = await withActor(actor, async (tx) => {
    const row = await tx.maybeOne<{ expires_at: Date; revoked_at: Date | null }>(
      "select expires_at, revoked_at from public.sessions where id = $1",
      [claims.sid],
    );
    if (!row || row.revoked_at || row.expires_at <= now) return false;
    if (actor.kind === "staff") {
      const staff = await tx.maybeOne<{ role: string; active: boolean }>(
        "select role, active from public.staff where id = $1",
        [actor.id],
      );
      return Boolean(staff?.active && staff.role === actor.role);
    }
    if (actor.kind === "student") {
      return Boolean(
        await tx.maybeOne("select 1 from public.students where id = $1 and active", [actor.id]),
      );
    }
    return Boolean(await tx.maybeOne("select 1 from public.guardians where id = $1", [actor.id]));
  });
  return ok ? actor : null;
}

export async function revokeSession(sessionId: string, clock: Clock): Promise<void> {
  await asSystem("auth.session.revoke", async (tx) => {
    await tx.query(
      "update public.sessions set revoked_at = $2 where id = $1 and revoked_at is null",
      [sessionId, clock.now()],
    );
  });
}

/** Sign out everywhere (e.g. after a guardian link is revoked by the office). */
export async function revokeAllSessions(subject: Subject, clock: Clock): Promise<number> {
  return asSystem("auth.session.revoke_all", async (tx) => {
    const rows = await tx.query(
      `update public.sessions set revoked_at = $3
        where subject_kind = $1 and subject_id = $2 and revoked_at is null returning id`,
      [subject.kind, subject.id, clock.now()],
    );
    return rows.length;
  });
}
