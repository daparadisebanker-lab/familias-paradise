import { z } from "zod";

import { withActor } from "@/lib/db";

import type { StaffActor } from "./actor";

/**
 * Audit log viewer (E1-09). The log holds ids, codes and changed column names, never the
 * content of windows or replies (writers are required to keep it that way; the viewer
 * shows only whitelisted detail keys as a second line of defence).
 */

export const auditFilterSchema = z.object({
  action: z.string().trim().max(80).optional(),
  actorKind: z.enum(["guardian", "staff", "student", "system", "anonymous"]).optional(),
  entity: z.string().trim().max(60).optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  before: z.coerce.number().int().positive().optional(),
});
export type AuditFilter = z.infer<typeof auditFilterSchema>;

export interface AuditRow {
  id: number;
  at: Date;
  actorKind: string;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  detail: Record<string, string>;
}

/** Detail keys shown in the viewer. Anything else stays in the database. */
const SAFE_DETAIL = [
  "fields",
  "reason",
  "via",
  "student_id",
  "section_id",
  "guardian_id",
  "staff_id",
] as const;

export const AUDIT_PAGE = 100;

export async function listAudit(actor: StaffActor, filter: AuditFilter): Promise<AuditRow[]> {
  const f = auditFilterSchema.parse(filter);
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{
      id: string | number;
      at: Date;
      actor_kind: string;
      actor_id: string | null;
      actor_role: string | null;
      action: string;
      entity: string | null;
      entity_id: string | null;
      detail: Record<string, unknown>;
      staff_name: string | null;
      guardian_name: string | null;
    }>(
      `select a.id, a.at, a.actor_kind, a.actor_id, a.actor_role, a.action, a.entity, a.entity_id, a.detail,
              s.display_name as staff_name, g.full_name as guardian_name
         from public.audit_log a
         left join public.staff s on a.actor_kind = 'staff' and s.id = a.actor_id
         left join public.guardians g on a.actor_kind = 'guardian' and g.id = a.actor_id
        where ($1::text is null or a.action ilike $1 || '%')
          and ($2::text is null or a.actor_kind = $2)
          and ($3::text is null or a.entity = $3)
          and ($4::date is null or a.at >= ($4::date::timestamp at time zone 'America/Lima'))
          and ($5::date is null or a.at < (($5::date + 1)::timestamp at time zone 'America/Lima'))
          and ($6::bigint is null or a.id < $6)
        order by a.id desc
        limit ${AUDIT_PAGE}`,
      [
        f.action || null,
        f.actorKind ?? null,
        f.entity || null,
        f.from ?? null,
        f.to ?? null,
        f.before ?? null,
      ],
    );
    return rows.map((r) => {
      const detail: Record<string, string> = {};
      for (const k of SAFE_DETAIL) {
        const v = r.detail?.[k];
        if (v === undefined || v === null) continue;
        // Free-text reasons (e.g. a coordinator's review read) are not shown; system reasons are codes.
        if (k === "reason" && r.action !== "system.run") continue;
        detail[k] = Array.isArray(v) ? v.join(", ") : String(v).slice(0, 200);
      }
      return {
        id: Number(r.id),
        at: r.at,
        actorKind: r.actor_kind,
        actorName: r.staff_name ?? r.guardian_name ?? null,
        actorRole: r.actor_role,
        action: r.action,
        entity: r.entity,
        entityId: r.entity_id,
        detail,
      };
    });
  });
}
