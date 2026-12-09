import { z } from "zod";

import { withActor, type Actor, type Tx } from "@/lib/db";
import { limaDateKey } from "@/lib/format";
import type { Channel } from "@/lib/domain/enums";

/**
 * E5-08: what did not reach a family this week, for the tutor panel and the office.
 * Runs under the person's own rights: tutors see their sections; coordination and the
 * office (admin) see the school; everyone else is refused by the database.
 *
 * Issue kinds: 'sin_autorizacion' (the guardian has not given the `datos` consent for the
 * child: nothing is sent until they answer /cuenta/autorizaciones), 'sin_canal' (no WhatsApp with opt-in and consent, no e-mail), 'fallido'
 * (every attempt failed), 'incierto' (the provider may have sent it; never re-sent
 * automatically), 'reintentando' (a retry or the e-mail fallback is waiting).
 */
export const DELIVERY_ISSUE_KINDS = [
  "sin_autorizacion",
  "sin_canal",
  "fallido",
  "incierto",
  "reintentando",
] as const;
export type DeliveryIssueKind = (typeof DELIVERY_ISSUE_KINDS)[number];

export interface DeliveryIssue {
  windowId: string;
  studentId: string;
  studentFirstName: string;
  sectionName: string;
  guardianId: string;
  guardianName: string;
  issue: DeliveryIssueKind;
  channel: Channel | null;
  attempts: number;
  errorCode: string | null;
  since: Date | null;
}

/** Copy for each kind, for whoever renders the list (es-PE, usted). */
export const DELIVERY_ISSUE_COPY: Record<DeliveryIssueKind, string> = {
  sin_autorizacion:
    "Sin autorización: la familia aún no acepta el uso de sus datos. No se envía hasta que responda en su cuenta.",
  sin_canal: "Sin canal: no hay WhatsApp autorizado ni correo. La oficina debe completar el dato.",
  fallido: "No llegó: fallaron todos los intentos.",
  incierto: "Sin confirmar: el envío pudo salir. No se reenvía solo; confirme con la familia.",
  reintentando: "Reintentando: el siguiente intento o el correo está en camino.",
};

type IssueRow = {
  window_id: string;
  student_id: string;
  student_first_name: string;
  section_name: string;
  guardian_id: string;
  guardian_name: string;
  issue: DeliveryIssueKind;
  channel: Channel | null;
  attempts: number;
  error_code: string | null;
  since: Date | null;
};

function toIssue(r: IssueRow): DeliveryIssue {
  return {
    windowId: r.window_id,
    studentId: r.student_id,
    studentFirstName: r.student_first_name,
    sectionName: r.section_name,
    guardianId: r.guardian_id,
    guardianName: r.guardian_name,
    issue: r.issue,
    channel: r.channel,
    attempts: r.attempts,
    errorCode: r.error_code,
    since: r.since ? new Date(r.since) : null,
  };
}

/**
 * The issues of the school week under way (the latest week that has started, in Lima) and
 * the one before, newest first: what the tutor panel, the office's Pendientes and the
 * leadership dashboard show. Runs in the caller's transaction, under their rights.
 */
export async function recentDeliveryIssuesTx(
  tx: Tx,
  now: Date,
): Promise<(DeliveryIssue & { weekNumber: number })[]> {
  const weeks = await tx.query<{ id: string; number: number }>(
    `select id, number from public.weeks
      where starts_on <= $1::date order by starts_on desc limit 2`,
    [limaDateKey(now)],
  );
  const out: (DeliveryIssue & { weekNumber: number })[] = [];
  for (const w of weeks) {
    const rows = await tx.query<IssueRow>("select * from app.delivery_issues($1)", [w.id]);
    for (const r of rows) out.push({ ...toIssue(r), weekNumber: Number(w.number) });
  }
  return out;
}

export async function recentDeliveryIssues(actor: Actor, now: Date) {
  return withActor(actor, (tx) => recentDeliveryIssuesTx(tx, now));
}

export async function deliveryIssues(actor: Actor, weekId: string): Promise<DeliveryIssue[]> {
  const week = z.uuid().parse(weekId);
  const rows = await withActor(actor, (tx) =>
    tx.query<IssueRow>("select * from app.delivery_issues($1)", [week]),
  );
  return rows.map(toIssue);
}
