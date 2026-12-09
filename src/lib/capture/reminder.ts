import { asSystem } from "@/lib/db";
import { env } from "@/lib/env";
import { limaParts } from "@/lib/format";
import type { Clock, Messenger } from "@/lib/ports";

import { weekStateAt } from "./week";

/**
 * E2-08 · Thursday reminder (`recordatorio-jueves`). On Thursday (Lima), each tutor whose
 * section still has students without a moment this week gets one message per section:
 * how many are missing and the link to the capture screen. It never names a child; the
 * names are behind the link, where the tutor's rights apply.
 *
 * Idempotent twice over: runJob claims one run per Lima day, and each message carries the
 * key `recordatorio-jueves:<week>:<section>:<tutor>`, so the Messenger sends it at most once
 * even if the job is re-run after a failure.
 *
 * Tutors only for now: whether specialist teachers are reminded too is decision D-05.
 */
export interface ReminderResult extends Record<string, unknown> {
  reminded: number;
  skipped?: "not_thursday" | "no_open_week";
  sections?: number;
}

export async function runThursdayReminder(
  clock: Clock,
  messenger: Messenger,
): Promise<ReminderResult> {
  const now = clock.now();
  if (limaParts(now).weekday !== 4) return { reminded: 0, skipped: "not_thursday" };
  const url = new URL("/docente/captura", env().APP_URL).toString();

  return asSystem("capture.reminder.thursday", async (tx) => {
    const state = await weekStateAt(tx, now);
    if (state.kind !== "open") return { reminded: 0, skipped: "no_open_week" };
    const week = state.week;
    const rows = await tx.query<{
      section_id: string;
      section_name: string;
      tutor_id: string;
      email: string;
      missing: number;
    }>(
      `select s.id as section_id, s.name as section_name, s.tutor_staff_id as tutor_id,
              sp.email, count(st.id)::int as missing
         from public.sections s
         join public.staff t on t.id = s.tutor_staff_id and t.active
         join public.staff_private sp on sp.staff_id = t.id
         join public.students st on st.section_id = s.id and st.active
         left join public.windows w on w.student_id = st.id and w.week_id = $1
        where s.school_year = $2
          and (w.id is null or w.status = 'sin_momento')
          and not exists (select 1 from public.week_markers m
                           where m.week_id = $1 and m.student_id = st.id and m.kind = 'ausente')
          and not exists (select 1 from public.week_markers m
                           where m.week_id = $1 and m.section_id = s.id
                             and m.kind = 'sin_clases_seccion')
        group by s.id, s.name, s.tutor_staff_id, sp.email
        order by s.name`,
      [week.id, week.school_year],
    );
    let reminded = 0;
    for (const r of rows) {
      const sent = await messenger.send(
        {
          channel: "email",
          to: r.email,
          template: "recordatorio_captura",
          variables: { section: r.section_name, count: String(r.missing), url },
          idempotencyKey: `recordatorio-jueves:${week.id}:${r.section_id}:${r.tutor_id}`,
        },
        tx,
      );
      if (sent.status === "accepted") reminded += 1;
    }
    return { reminded, sections: rows.length };
  });
}
