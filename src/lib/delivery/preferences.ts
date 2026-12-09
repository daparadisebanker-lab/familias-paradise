import { z } from "zod";

import { withActor, type Actor, type Tx } from "@/lib/db";
import { CHANNELS, type Channel } from "@/lib/domain/enums";

import { DELIVERY_POLICY } from "./policy";

/**
 * E5-07: notification preferences and quiet hours. Data and enforcement live here and in the
 * delivery job; the settings screen belongs to the account area (/cuenta), which calls these
 * under the guardian's own session. RLS lets a guardian read and write only their own row.
 */
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora en formato HH:MM.");

export const notificationPreferencesSchema = z
  .object({
    /** null: WhatsApp when possible, otherwise e-mail. */
    preferredChannel: z.enum(CHANNELS).nullable(),
    /** Both null: the default quiet hours (21:00–07:00). */
    quietStart: hhmm.nullable(),
    quietEnd: hhmm.nullable(),
  })
  .refine((v) => (v.quietStart === null) === (v.quietEnd === null), {
    message: "Indique el inicio y el fin, o ninguno.",
  })
  .refine((v) => v.quietStart === null || v.quietStart !== v.quietEnd, {
    message: "El inicio y el fin no pueden ser iguales.",
  });
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

export const DEFAULT_PREFERENCES: NotificationPreferences & { quietIsDefault: boolean } = {
  preferredChannel: null,
  quietStart: DELIVERY_POLICY.quietDefault.start,
  quietEnd: DELIVERY_POLICY.quietDefault.end,
  quietIsDefault: true,
};

export type StoredPreferences = NotificationPreferences & { quietIsDefault: boolean };

/**
 * Reads one guardian's row inside the caller's transaction (RLS: only their own row, or the
 * office). The single read path: /cuenta, the data export and the tests use it.
 */
export async function readNotificationPreferences(
  tx: Tx,
  guardianId: string,
): Promise<StoredPreferences & { saved: boolean }> {
  const row = await tx.maybeOne<{
    preferred_channel: Channel | null;
    quiet_start: string | null;
    quiet_end: string | null;
  }>(
    `select preferred_channel, to_char(quiet_start, 'HH24:MI') as quiet_start,
            to_char(quiet_end, 'HH24:MI') as quiet_end
       from public.notification_preferences where guardian_id = $1`,
    [guardianId],
  );
  if (!row) return { ...DEFAULT_PREFERENCES, saved: false };
  return {
    preferredChannel: row.preferred_channel,
    quietStart: row.quiet_start ?? DEFAULT_PREFERENCES.quietStart,
    quietEnd: row.quiet_end ?? DEFAULT_PREFERENCES.quietEnd,
    quietIsDefault: row.quiet_start === null,
    saved: true,
  };
}

/**
 * Writes one guardian's row inside the caller's transaction. Quiet hours equal to the default
 * are stored as null, so a later change of the school's default reaches them too.
 */
export async function writeNotificationPreferences(
  tx: Tx,
  guardianId: string,
  input: NotificationPreferences,
): Promise<NotificationPreferences> {
  const p = notificationPreferencesSchema.parse(input);
  const isDefault =
    p.quietStart === DELIVERY_POLICY.quietDefault.start &&
    p.quietEnd === DELIVERY_POLICY.quietDefault.end;
  const quietStart = isDefault ? null : p.quietStart;
  const quietEnd = isDefault ? null : p.quietEnd;
  await tx.query(
    `insert into public.notification_preferences (guardian_id, preferred_channel, quiet_start, quiet_end)
     values ($1, $2, $3::time, $4::time)
     on conflict (guardian_id) do update
       set preferred_channel = excluded.preferred_channel,
           quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end`,
    [guardianId, p.preferredChannel, quietStart, quietEnd],
  );
  return { preferredChannel: p.preferredChannel, quietStart, quietEnd };
}

export async function getNotificationPreferences(actor: Actor): Promise<StoredPreferences> {
  if (actor.kind !== "guardian") throw new Error("forbidden: guardians only");
  const stored = await withActor(actor, (tx) => readNotificationPreferences(tx, actor.id));
  return {
    preferredChannel: stored.preferredChannel,
    quietStart: stored.quietStart,
    quietEnd: stored.quietEnd,
    quietIsDefault: stored.quietIsDefault,
  };
}

export async function setNotificationPreferences(
  actor: Actor,
  input: unknown,
): Promise<NotificationPreferences> {
  if (actor.kind !== "guardian") throw new Error("forbidden: guardians only");
  const p = notificationPreferencesSchema.parse(input);
  return withActor(actor, (tx) => writeNotificationPreferences(tx, actor.id, p));
}
