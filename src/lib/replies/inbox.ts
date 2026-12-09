import { z } from "zod";

import { withActor, type Actor } from "@/lib/db";
import { formatThreadLabel, studentShortName } from "@/lib/format";
import { getMediaStore } from "@/lib/ports";

import { dueAt, promiseState, type PromiseState } from "./promise";

/**
 * The tutor's inbox of family replies (E7-03). Read under the tutor's identity: RLS limits
 * it to replies on windows of their sections. Audio URLs are signed only after that read.
 */
export interface InboxReply {
  id: string;
  windowId: string;
  studentName: string;
  sectionName: string;
  guardianName: string;
  relationship: string | null;
  weekLabel: string;
  windowMoment: string | null;
  windowQuestion: string | null;
  text: string | null;
  transcript: string | null;
  audio: { url: string; seconds: number } | null;
  mapaAgreement: boolean;
  createdAt: string;
  dueAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  reminderSentAt: string | null;
  promise: PromiseState;
}

export interface Inbox {
  waiting: InboxReply[];
  acknowledged: InboxReply[];
}

const iso = (v: unknown) => (v instanceof Date ? v : new Date(String(v))).toISOString();

export async function loadInbox(actor: Actor & { kind: "staff" }, now: Date): Promise<Inbox> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<Record<string, unknown>>(
      `select r.id, r.window_id, r.text, r.transcript, r.audio_path, r.audio_seconds, r.mapa_agreement,
              r.created_at, r.acknowledged_at, ack.display_name as acknowledged_by,
              st.first_name, st.last_name, sec.name as section_name,
              coalesce(g.preferred_name, split_part(g.full_name, ' ', 1)) as guardian_name,
              gs.relationship, w.moment, w.question, wk.number as week_number, wk.ends_on,
              rr.sent_at as reminder_sent_at
         from public.replies r
         join public.windows w on w.id = r.window_id
         join public.weeks wk on wk.id = w.week_id
         join public.students st on st.id = w.student_id
         join public.sections sec on sec.id = st.section_id
         left join public.guardians g on g.id = r.guardian_id
         left join public.guardian_students gs on gs.guardian_id = r.guardian_id and gs.student_id = st.id
         left join public.staff ack on ack.id = r.acknowledged_by
         left join public.reply_reminders rr on rr.reply_id = r.id
        order by (r.acknowledged_at is null) desc, r.created_at asc`,
    );
    const media = getMediaStore();
    const all: InboxReply[] = rows.map((r) => {
      const created = new Date(iso(r.created_at));
      const acknowledgedAt = r.acknowledged_at ? iso(r.acknowledged_at) : null;
      const endsOn =
        r.ends_on instanceof Date ? r.ends_on.toISOString().slice(0, 10) : String(r.ends_on);
      return {
        id: String(r.id),
        windowId: String(r.window_id),
        studentName: studentShortName(String(r.first_name), String(r.last_name)),
        sectionName: String(r.section_name),
        guardianName: String(r.guardian_name ?? ""),
        relationship: (r.relationship as string | null) ?? null,
        weekLabel: formatThreadLabel({ number: Number(r.week_number), ends_on: endsOn }),
        windowMoment: (r.moment as string | null) ?? null,
        windowQuestion: (r.question as string | null) ?? null,
        text: (r.text as string | null) ?? null,
        transcript: (r.transcript as string | null) ?? null,
        audio: r.audio_path
          ? {
              url: media.signedUrl(String(r.audio_path), { now }),
              seconds: Number(r.audio_seconds ?? 0),
            }
          : null,
        mapaAgreement: Boolean(r.mapa_agreement),
        createdAt: created.toISOString(),
        dueAt: dueAt(created).toISOString(),
        acknowledgedAt,
        acknowledgedBy: (r.acknowledged_by as string | null) ?? null,
        reminderSentAt: r.reminder_sent_at ? iso(r.reminder_sent_at) : null,
        promise: promiseState(created, acknowledgedAt != null, now),
      };
    });
    return {
      waiting: all.filter((r) => !r.acknowledgedAt),
      acknowledged: all
        .filter((r) => r.acknowledgedAt)
        .sort((a, b) => b.acknowledgedAt!.localeCompare(a.acknowledgedAt!))
        .slice(0, 20),
    };
  });
}

export const acknowledgeInput = z.object({ replyId: z.uuid() });

/**
 * The tutor confirms they read the reply. Only the acknowledgement changes (the family's
 * words never do: replies_guard). Idempotent: a second acknowledgement keeps the first.
 */
export async function acknowledgeReply(
  actor: Actor & { kind: "staff" },
  raw: unknown,
  now: Date,
): Promise<{ acknowledged: boolean }> {
  const { replyId } = acknowledgeInput.parse(raw);
  return withActor(actor, async (tx) => {
    const rows = await tx.query(
      `update public.replies set acknowledged_by = $2, acknowledged_at = $3
        where id = $1 and acknowledged_at is null returning id`,
      [replyId, actor.id, now],
    );
    if (rows.length > 0) return { acknowledged: true };
    const seen = await tx.maybeOne("select 1 from public.replies where id = $1", [replyId]);
    if (!seen) throw new Error("not_found");
    return { acknowledged: false };
  });
}
