import { z } from "zod";

import { withActor, type Actor } from "@/lib/db";
import { studentShortName } from "@/lib/format";

/**
 * "Lo que se repite" (E8-02) as the tutor reviews it. A pattern is proposed by the system
 * (or a tutor) and reaches the family's year thread only once a person of the section
 * approves it, in their own name; an approved one can be withdrawn, never rewritten
 * (thread_patterns_guard). Runs under the tutor's rights: RLS limits it to the section.
 */
export interface PanelPattern {
  id: string;
  studentId: string;
  studentName: string;
  statement: string;
  detail: string | null;
  /** How many windows it rests on (the evidence the family sees linked). */
  evidence: number;
  status: "propuesto" | "aprobado";
  reviewedAt: string | null;
  reviewedBy: string | null;
}

const iso = (v: unknown) => (v instanceof Date ? v : new Date(String(v))).toISOString();

export async function loadPatterns(
  actor: Actor & { kind: "staff" },
  sectionId: string,
  schoolYear: number,
): Promise<PanelPattern[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<Record<string, unknown>>(
      `select p.id, p.student_id, st.first_name, st.last_name, p.statement, p.detail,
              coalesce(array_length(p.window_ids, 1), 0) as evidence, p.status,
              p.reviewed_at, s.display_name as reviewed_by
         from public.thread_patterns p
         join public.students st on st.id = p.student_id
         left join public.staff s on s.id = p.reviewed_by
        where st.section_id = $1 and p.status in ('propuesto', 'aprobado')
          and p.school_year = $2
        order by (p.status = 'propuesto') desc, st.first_name, p.created_at`,
      [sectionId, schoolYear],
    );
    return rows.map((r) => ({
      id: String(r.id),
      studentId: String(r.student_id),
      studentName: studentShortName(String(r.first_name), String(r.last_name)),
      statement: String(r.statement),
      detail: (r.detail as string | null) ?? null,
      evidence: Number(r.evidence),
      status: r.status as PanelPattern["status"],
      reviewedAt: r.reviewed_at ? iso(r.reviewed_at) : null,
      reviewedBy: (r.reviewed_by as string | null) ?? null,
    }));
  });
}

export const reviewPatternInput = z.object({
  patternId: z.uuid(),
  decision: z.enum(["aprobado", "descartado"]),
});

/**
 * Approve a proposed pattern, or withdraw one (proposed or approved). Idempotent; the
 * database refuses anything else (a discarded one never comes back, text never changes).
 */
export async function reviewPattern(
  actor: Actor & { kind: "staff" },
  raw: unknown,
): Promise<{ changed: boolean }> {
  const { patternId, decision } = reviewPatternInput.parse(raw);
  return withActor(actor, async (tx) => {
    const from = decision === "aprobado" ? ["propuesto"] : ["propuesto", "aprobado"];
    const rows = await tx.query(
      `update public.thread_patterns set status = $2, reviewed_by = $3, reviewed_at = now()
        where id = $1 and status = any($4::text[]) returning id`,
      [patternId, decision, actor.id, from],
    );
    if (rows.length > 0) return { changed: true };
    const seen = await tx.maybeOne("select 1 from public.thread_patterns where id = $1", [
      patternId,
    ]);
    if (!seen) throw new Error("not_found");
    return { changed: false };
  });
}
