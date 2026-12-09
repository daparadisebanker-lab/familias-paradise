import { z } from "zod";

import { withActor } from "@/lib/db";

import type { StaffActor } from "./actor";

/**
 * The office's queue of deletion and export requests (E1-08). Deletion is never automatic:
 * the office follows the written procedure (L-04, pending) and records the outcome here.
 */

export interface RequestRow {
  id: string;
  kind: "exportacion" | "eliminacion";
  status: "pendiente" | "en_proceso" | "atendida" | "rechazada";
  guardianName: string;
  studentName: string | null;
  note: string | null;
  requestedAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
}

export async function listRequests(
  actor: StaffActor,
  filter: { open?: boolean } = {},
): Promise<RequestRow[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<{
        id: string;
        kind: RequestRow["kind"];
        status: RequestRow["status"];
        full_name: string;
        first_name: string | null;
        last_name: string | null;
        guardian_note: string | null;
        requested_at: Date;
        resolved_at: Date | null;
        resolver: string | null;
        resolution_note: string | null;
      }>(
        `select r.id, r.kind, r.status, g.full_name, st.first_name, st.last_name, r.guardian_note,
                r.requested_at, r.resolved_at, s.display_name as resolver, r.resolution_note
           from public.data_requests r
           join public.guardians g on g.id = r.guardian_id
           left join public.students st on st.id = r.student_id
           left join public.staff s on s.id = r.resolved_by
          where (not $1 or r.status in ('pendiente', 'en_proceso'))
          order by (r.status in ('pendiente', 'en_proceso')) desc, r.requested_at desc
          limit 200`,
        [Boolean(filter.open)],
      )
    ).map((r) => ({
      id: r.id,
      kind: r.kind,
      status: r.status,
      guardianName: r.full_name,
      studentName: r.first_name ? `${r.first_name} ${r.last_name}` : null,
      note: r.guardian_note,
      requestedAt: r.requested_at,
      resolvedAt: r.resolved_at,
      resolvedBy: r.resolver,
      resolutionNote: r.resolution_note,
    })),
  );
}

export const resolveSchema = z
  .object({
    requestId: z.uuid(),
    status: z.enum(["en_proceso", "atendida", "rechazada"]),
    note: z.string().trim().max(300).optional(),
  })
  .refine((v) => v.status !== "rechazada" || (v.note && v.note.length >= 5), {
    message: "Escriba por qué no procede.",
    path: ["note"],
  });

export async function resolveRequest(
  actor: StaffActor,
  input: z.input<typeof resolveSchema>,
  now: Date,
) {
  const v = resolveSchema.parse(input);
  const closing = v.status !== "en_proceso";
  await withActor(actor, async (tx) => {
    const rows = await tx.query(
      `update public.data_requests
          set status = $2, resolved_at = $3, resolved_by = $4, resolution_note = coalesce($5, resolution_note)
        where id = $1 and status in ('pendiente', 'en_proceso') returning id`,
      [v.requestId, v.status, closing ? now : null, closing ? actor.id : null, v.note || null],
    );
    if (!rows.length) throw new Error("request_closed: already resolved");
  });
}
