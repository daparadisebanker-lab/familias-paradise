import { z } from "zod";

import { withActor } from "@/lib/db";
import type { Channel, Stage } from "@/lib/domain/enums";

import type { GuardianActor } from "./service";

/**
 * The guardian's account (E1-08, E11-09, E5-07): their children and who can see them,
 * notification preferences and data requests. All under the guardian's own withActor.
 */

export interface AccountChild {
  id: string;
  firstName: string;
  lastName: string;
  sectionName: string;
  stage: Stage;
  tutor: string | null;
  teachers: { name: string; area: string | null }[];
  /** People of the guardian's household with access, and how many from other households. */
  household: { name: string; relationship: string; verified: boolean; isSelf: boolean }[];
  otherHouseholds: number;
}

export interface PendingLink {
  firstName: string;
  relationship: string;
}

export interface AccountSummary {
  guardian: { fullName: string; preferredName: string | null };
  contact: { phone: string | null; email: string | null; whatsappOptIn: boolean };
  children: AccountChild[];
  pendingLinks: PendingLink[];
  preferences: NotificationPreferences;
  requests: DataRequestRow[];
}

export interface NotificationPreferences {
  channel: Channel;
  quietStart: string | null;
  quietEnd: string | null;
  saved: boolean;
}

export interface DataRequestRow {
  id: string;
  kind: "exportacion" | "eliminacion";
  status: "pendiente" | "en_proceso" | "atendida" | "rechazada";
  requestedAt: Date;
  resolvedAt: Date | null;
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

export async function getAccountSummary(actor: GuardianActor): Promise<AccountSummary> {
  return withActor(actor, async (tx) => {
    const guardian = await tx.one<{ full_name: string; preferred_name: string | null }>(
      "select full_name, preferred_name from public.guardians where id = $1",
      [actor.id],
    );
    const contact = await tx.maybeOne<{
      phone_e164: string | null;
      email: string | null;
      whatsapp_opt_in_at: Date | null;
    }>(
      "select phone_e164, email, whatsapp_opt_in_at from public.guardian_contacts where guardian_id = $1",
      [actor.id],
    );
    const kids = await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      name: string;
      stage: Stage;
      tutor: string | null;
    }>(
      `select st.id, st.first_name, st.last_name, s.name, s.stage,
              (select t.display_name from public.staff t where t.id = s.tutor_staff_id) as tutor
         from public.students st join public.sections s on s.id = st.section_id
        where st.id in (select app.my_student_ids())
        order by st.birth_date nulls last, st.first_name`,
    );
    const teachers = await tx.query<{
      student_id: string;
      display_name: string;
      area: string | null;
      is_tutor: boolean;
    }>("select * from app.my_children_teachers() order by is_tutor desc, display_name");
    const access = await tx.query<{
      student_id: string;
      full_name: string | null;
      relationship: string | null;
      same_household: boolean;
      verified: boolean;
      is_self: boolean;
    }>("select * from app.my_family_access()");
    const pending = await tx.query<{ first_name: string | null; relationship: string }>(
      `select st.first_name, gs.relationship
         from public.guardian_students gs left join public.students st on st.id = gs.student_id
        where gs.guardian_id = $1 and gs.verified_at is null and gs.revoked_at is null`,
      [actor.id],
    );
    const prefs = await tx.maybeOne<{
      channel: Channel;
      quiet_hours_start: string | null;
      quiet_hours_end: string | null;
    }>(
      "select channel, quiet_hours_start, quiet_hours_end from public.notification_preferences where guardian_id = $1",
      [actor.id],
    );
    const requests = await tx.query<{
      id: string;
      kind: DataRequestRow["kind"];
      status: DataRequestRow["status"];
      requested_at: Date;
      resolved_at: Date | null;
    }>(
      `select id, kind, status, requested_at, resolved_at from public.data_requests
        where guardian_id = $1 order by requested_at desc limit 20`,
      [actor.id],
    );
    return {
      guardian: { fullName: guardian.full_name, preferredName: guardian.preferred_name },
      contact: {
        phone: contact?.phone_e164 ?? null,
        email: contact?.email ?? null,
        whatsappOptIn: Boolean(contact?.whatsapp_opt_in_at),
      },
      children: kids.map((k) => {
        const rows = access.filter((a) => a.student_id === k.id);
        return {
          id: k.id,
          firstName: k.first_name,
          lastName: k.last_name,
          sectionName: k.name,
          stage: k.stage,
          tutor: k.tutor,
          teachers: teachers
            .filter((t) => t.student_id === k.id && !t.is_tutor)
            .map((t) => ({ name: t.display_name, area: t.area })),
          household: rows
            .filter((a) => a.same_household && a.full_name)
            .map((a) => ({
              name: a.full_name!,
              relationship: a.relationship ?? "",
              verified: a.verified,
              isSelf: a.is_self,
            })),
          otherHouseholds: rows.filter((a) => !a.same_household && a.verified).length,
        };
      }),
      pendingLinks: pending.map((p) => ({
        firstName: p.first_name ?? "",
        relationship: p.relationship,
      })),
      preferences: {
        channel: prefs?.channel ?? (contact?.phone_e164 ? "whatsapp" : "email"),
        quietStart: hhmm(prefs?.quiet_hours_start ?? null),
        quietEnd: hhmm(prefs?.quiet_hours_end ?? null),
        saved: Boolean(prefs),
      },
      requests: requests.map((r) => ({
        id: r.id,
        kind: r.kind,
        status: r.status,
        requestedAt: r.requested_at,
        resolvedAt: r.resolved_at,
      })),
    };
  });
}

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use el formato 21:00.");

export const preferencesSchema = z
  .object({
    channel: z.enum(["whatsapp", "email"]),
    quiet: z.boolean(),
    quietStart: time.optional(),
    quietEnd: time.optional(),
  })
  .refine((v) => !v.quiet || (v.quietStart && v.quietEnd && v.quietStart !== v.quietEnd), {
    message: "Indique una hora de inicio y una de fin distintas.",
    path: ["quietEnd"],
  });
export type PreferencesInput = z.infer<typeof preferencesSchema>;

export class AccountError extends Error {
  constructor(
    readonly code: "whatsapp_unavailable" | "email_unavailable" | "deletion_already_open",
  ) {
    super(`${code}: account change refused`);
    this.name = "AccountError";
  }
}

/** Save channel and quiet hours. WhatsApp needs a phone on file and the WhatsApp consent. */
export async function savePreferences(
  actor: GuardianActor,
  input: PreferencesInput,
): Promise<void> {
  const v = preferencesSchema.parse(input);
  await withActor(actor, async (tx) => {
    const contact = await tx.maybeOne<{ phone_e164: string | null; email: string | null }>(
      "select phone_e164, email from public.guardian_contacts where guardian_id = $1",
      [actor.id],
    );
    if (v.channel === "whatsapp") {
      const consent = await tx.maybeOne(
        `select 1 from public.consents where guardian_id = $1 and kind = 'whatsapp' and revoked_at is null limit 1`,
        [actor.id],
      );
      if (!contact?.phone_e164 || !consent) throw new AccountError("whatsapp_unavailable");
      await tx.query("select app.set_my_whatsapp_opt_in(true)");
    }
    if (v.channel === "email" && !contact?.email) throw new AccountError("email_unavailable");
    await tx.query(
      `insert into public.notification_preferences (guardian_id, channel, quiet_hours_start, quiet_hours_end)
       values ($1, $2, $3, $4)
       on conflict (guardian_id) do update
         set channel = excluded.channel, quiet_hours_start = excluded.quiet_hours_start,
             quiet_hours_end = excluded.quiet_hours_end`,
      [actor.id, v.channel, v.quiet ? v.quietStart : null, v.quiet ? v.quietEnd : null],
    );
  });
}

export const deletionRequestSchema = z.object({
  studentId: z.uuid().nullable(),
  note: z.string().trim().max(500).optional(),
});

/** A request for the office. Nothing is deleted automatically (D-10, L-04). */
export async function requestDeletion(
  actor: GuardianActor,
  input: z.infer<typeof deletionRequestSchema>,
  now: Date,
): Promise<void> {
  const v = deletionRequestSchema.parse(input);
  await withActor(actor, async (tx) => {
    const open = await tx.maybeOne(
      `select 1 from public.data_requests where guardian_id = $1 and kind = 'eliminacion'
          and status in ('pendiente', 'en_proceso')`,
      [actor.id],
    );
    if (open) throw new AccountError("deletion_already_open");
    await tx.query(
      `insert into public.data_requests (guardian_id, kind, status, student_id, guardian_note, requested_at)
       values ($1, 'eliminacion', 'pendiente', $2, $3, $4)`,
      [actor.id, v.studentId, v.note || null, now],
    );
  });
}
