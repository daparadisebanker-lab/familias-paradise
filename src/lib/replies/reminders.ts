import { createHash } from "node:crypto";

import { asSystem } from "@/lib/db";
import { env } from "@/lib/env";
import { limaParts } from "@/lib/format";
import { getMessenger } from "@/lib/ports";
import type { Clock } from "@/lib/ports/clock";

import { remindBefore } from "./promise";

/**
 * Job "recordatorio-respuestas" (E7-04). Hourly: every reply still unacknowledged 18 hours
 * after it arrived gets one reminder to the tutor of the student's section, grouped into
 * one message per tutor. Safe to run twice: `reply_reminders` holds one row per reply,
 * and the Messenger idempotency key covers the exact set of replies in the message.
 * The message carries no content about any child: a count and a link.
 */
export const REPLY_REMINDER_JOB = "recordatorio-respuestas";

export function replyReminderKey(clock: Clock): string {
  const p = limaParts(clock.now());
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}`;
}

export async function sendReplyReminders(clock: Clock): Promise<Record<string, unknown>> {
  const now = clock.now();
  return asSystem("replies.remind", async (tx) => {
    const due = await tx.query<{ reply_id: string; staff_id: string; email: string | null }>(
      `select r.id as reply_id, s.tutor_staff_id as staff_id, sp.email
         from public.replies r
         join public.windows w on w.id = r.window_id
         join public.students st on st.id = w.student_id
         join public.sections s on s.id = st.section_id
         join public.staff t on t.id = s.tutor_staff_id and t.active
         left join public.staff_private sp on sp.staff_id = s.tutor_staff_id
        where r.acknowledged_at is null
          and r.created_at <= $1
          and not exists (select 1 from public.reply_reminders rr where rr.reply_id = r.id)
        order by r.created_at`,
      [remindBefore(now)],
    );
    const byTutor = new Map<string, { email: string | null; replies: string[] }>();
    for (const d of due) {
      const entry = byTutor.get(d.staff_id) ?? { email: d.email, replies: [] };
      entry.replies.push(d.reply_id);
      byTutor.set(d.staff_id, entry);
    }
    const url = new URL("/docente/respuestas", env().APP_URL).toString();
    let sent = 0;
    let withoutAddress = 0;
    for (const [staffId, { email, replies }] of byTutor) {
      if (!email) {
        withoutAddress += 1;
        continue;
      }
      const digest = createHash("sha256").update(replies.slice().sort().join(",")).digest("hex");
      await getMessenger().send(
        {
          channel: "email",
          to: email,
          template: "respuesta_pendiente",
          variables: { count: String(replies.length), url },
          idempotencyKey: `respuesta_pendiente:${staffId}:${digest.slice(0, 32)}`,
        },
        tx,
      );
      for (const replyId of replies) {
        await tx.query(
          `insert into public.reply_reminders (reply_id, staff_id, channel, sent_at)
           values ($1, $2, 'email', $3) on conflict (reply_id) do nothing`,
          [replyId, staffId, now],
        );
      }
      sent += 1;
    }
    return { replies: due.length, tutors: sent, withoutAddress };
  });
}
