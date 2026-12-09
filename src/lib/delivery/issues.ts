import { z } from "zod";

import { withActor, type Actor } from "@/lib/db";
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

export async function deliveryIssues(actor: Actor, weekId: string): Promise<DeliveryIssue[]> {
  const week = z.uuid().parse(weekId);
  const rows = await withActor(actor, (tx) =>
    tx.query<{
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
    }>("select * from app.delivery_issues($1)", [week]),
  );
  return rows.map((r) => ({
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
    since: r.since,
  }));
}
