import { z } from "zod";

import { asSystem, withActor } from "@/lib/db";

import type { StaffActor } from "./actor";

/**
 * Office verification of guardian–student links before first access (E1-06). A guardian
 * without a verified, non-revoked link gets no session (auth) and sees nothing (RLS).
 * The review guard in the database makes the verifier and revoker the signed-in admin.
 */

export interface LinkRow {
  guardianId: string;
  studentId: string;
  guardianName: string;
  guardianRef: string | null;
  phone: string | null;
  email: string | null;
  studentName: string;
  studentRef: string | null;
  sectionName: string;
  relationship: string;
  household: number;
  createdAt: Date;
  /** Other guardians already verified for this student (helps the office decide). */
  otherVerified: number;
}

export async function listPendingLinks(actor: StaffActor): Promise<LinkRow[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{
      guardian_id: string;
      student_id: string;
      full_name: string;
      g_ref: string | null;
      phone_e164: string | null;
      email: string | null;
      first_name: string;
      last_name: string;
      s_ref: string | null;
      name: string;
      relationship: string;
      household: number;
      created_at: Date;
      other_verified: number;
    }>(
      `select gs.guardian_id, gs.student_id, g.full_name, g.external_ref as g_ref, c.phone_e164, c.email,
              st.first_name, st.last_name, st.external_ref as s_ref, s.name, gs.relationship, gs.household,
              gs.created_at,
              (select count(*)::int from public.guardian_students o
                where o.student_id = gs.student_id and o.guardian_id <> gs.guardian_id
                  and o.verified_at is not null and o.revoked_at is null) as other_verified
         from public.guardian_students gs
         join public.guardians g on g.id = gs.guardian_id
         left join public.guardian_contacts c on c.guardian_id = g.id
         join public.students st on st.id = gs.student_id
         join public.sections s on s.id = st.section_id
        where gs.verified_at is null and gs.revoked_at is null and st.active
        order by gs.created_at, s.name, st.last_name`,
    );
    return rows.map((r) => ({
      guardianId: r.guardian_id,
      studentId: r.student_id,
      guardianName: r.full_name,
      guardianRef: r.g_ref,
      phone: r.phone_e164,
      email: r.email,
      studentName: `${r.first_name} ${r.last_name}`,
      studentRef: r.s_ref,
      sectionName: r.name,
      relationship: r.relationship,
      household: r.household,
      createdAt: r.created_at,
      otherVerified: r.other_verified,
    }));
  });
}

export const linkKeySchema = z.object({ guardianId: z.uuid(), studentId: z.uuid() });
export const rejectSchema = linkKeySchema.extend({
  reason: z.string().trim().min(5, "Escriba el motivo en una frase.").max(200),
});

export class LinkError extends Error {
  constructor(readonly code: "link_not_pending") {
    super(`${code}: link review refused`);
    this.name = "LinkError";
  }
}

export async function verifyLink(
  actor: StaffActor,
  input: z.infer<typeof linkKeySchema>,
  now: Date,
) {
  const v = linkKeySchema.parse(input);
  await withActor(actor, async (tx) => {
    const rows = await tx.query(
      `update public.guardian_students set verified_at = $3, verified_by_staff_id = $4
        where guardian_id = $1 and student_id = $2 and verified_at is null and revoked_at is null
        returning guardian_id`,
      [v.guardianId, v.studentId, now, actor.id],
    );
    if (!rows.length) throw new LinkError("link_not_pending");
  });
}

/** Reject a pending link, or end a verified one, with a reason. Ends the guardian's sessions
 * when no verified link remains. */
export async function revokeLink(
  actor: StaffActor,
  input: z.infer<typeof rejectSchema>,
  now: Date,
) {
  const v = rejectSchema.parse(input);
  const remaining = await withActor(actor, async (tx) => {
    const rows = await tx.query(
      `update public.guardian_students set revoked_at = $3, revoked_by = $4, decision_note = $5
        where guardian_id = $1 and student_id = $2 and revoked_at is null returning guardian_id`,
      [v.guardianId, v.studentId, now, actor.id, v.reason],
    );
    if (!rows.length) throw new LinkError("link_not_pending");
    const left = await tx.one<{ n: number }>(
      `select count(*)::int as n from public.guardian_students
        where guardian_id = $1 and verified_at is not null and revoked_at is null`,
      [v.guardianId],
    );
    return left.n;
  });
  if (remaining === 0) await endGuardianSessions(v.guardianId, now);
}

/** Sessions are system rows (no person reads them); the revocation itself was audited. */
export async function endGuardianSessions(guardianId: string, now: Date): Promise<void> {
  await asSystem("admin.link.end_sessions", (tx) =>
    tx.query(
      `update public.sessions set revoked_at = $2
        where subject_kind = 'guardian' and subject_id = $1 and revoked_at is null`,
      [guardianId, now],
    ),
  );
}
