import { asSystem } from "@/lib/db";
import { env } from "@/lib/env";
import { addDays, formatWeekLabel, limaDateKey, limaParts } from "@/lib/format";
import { log } from "@/lib/log";
import type { Clock } from "@/lib/ports/clock";
import type { Messenger } from "@/lib/ports/messenger";
import { lastDeliveredWeek } from "@/lib/student/week";

import { loadDashboard } from "./dashboard";
import { formatPct } from "./measures";

/**
 * E12-04: Monday summary of last Friday's week to leadership and coordination, by e-mail
 * through the Messenger port. Aggregates only: no names, no window or reply content. Each
 * recipient's numbers are computed under their own claims (withActor inside
 * loadDashboard), so a coordinator's e-mail covers only their stages.
 *
 * Idempotent twice over: runJob claims (job, key) once per Lima calendar week, and every
 * message carries the key informe-direccion:<week id>:<staff id>, so a retry never sends
 * a second copy.
 */
export const REPORT_JOB = "informe-direccion";

/** Monday (Lima) of the week containing `now`: one run per calendar week. */
export function reportJobKey(now: Date): string {
  const day = limaDateKey(now);
  const weekday = limaParts(now).weekday; // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

export async function sendLeadershipReport(deps: {
  clock: Clock;
  messenger: Messenger;
}): Promise<{ week: number | null; sent: number; duplicates: number }> {
  const now = deps.clock.now();
  const setup = await asSystem("insights.report.recipients", async (tx) => {
    const week = await lastDeliveredWeek(tx, now);
    const recipients = await tx.query<{
      id: string;
      role: "leadership" | "coordinator";
      email: string;
    }>(
      `select s.id, s.role::text as role, sp.email
         from public.staff s join public.staff_private sp on sp.staff_id = s.id
        where s.active and s.role in ('leadership', 'coordinator')
        order by s.role, s.id`,
    );
    return { week, recipients };
  });
  if (!setup.week) return { week: null, sent: 0, duplicates: 0 };

  let sent = 0;
  let duplicates = 0;
  for (const r of setup.recipients) {
    const d = await loadDashboard(
      { kind: "staff", id: r.id, role: r.role },
      now,
      setup.week.number,
    );
    if (!d || d.rows.length === 0) continue; // a coordinator with no stage assigned yet
    const result = await asSystem("insights.report.send", (tx) =>
      deps.messenger.send(
        {
          channel: "email",
          to: r.email,
          template: "informe_direccion",
          variables: {
            week: formatWeekLabel(d.week),
            coverage: `${d.coverage.n} de ${d.coverage.of}`,
            opened: formatPct(d.openedBeforeMonday),
            replied: String(d.replied.n),
            equity: String(d.equityTotal),
            url: `${env().APP_URL}/direccion?semana=${d.week.number}`,
          },
          idempotencyKey: `${REPORT_JOB}:${d.week.id}:${r.id}`,
        },
        tx,
      ),
    );
    if (result.status === "duplicate") duplicates += 1;
    else sent += 1;
  }
  log.info("insights.report.sent", { week: setup.week.number, sent, duplicates });
  return { week: setup.week.number, sent, duplicates };
}
