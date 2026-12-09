import "server-only";

import { z } from "zod";

import { withActor } from "@/lib/db";
import type { StaffActor } from "@/lib/auth/guards";

import { CaptureError } from "./errors";
import { weekStateAt } from "./week";

/**
 * "Sin ventana esta semana: ausente" (spec §13). The teacher marks a student absent for the
 * open week; the student leaves the "Les falta" list and the family gets nothing automatic.
 * Written to week_markers under the teacher's rights (policy: own name, own section).
 * Only the office can remove a marker.
 */
export const absenceInput = z.object({ studentId: z.uuid() });

export async function markAbsent(
  actor: StaffActor,
  raw: unknown,
  now: Date,
): Promise<{ created: boolean }> {
  const parsed = absenceInput.safeParse(raw);
  if (!parsed.success) throw new CaptureError("input_invalid");
  const { studentId } = parsed.data;
  return withActor(actor, async (tx) => {
    const student = await tx.maybeOne(
      "select id from public.students where id = $1 and section_id in (select app.my_section_ids())",
      [studentId],
    );
    if (!student) throw new CaptureError("student_not_in_section");
    const week = await weekStateAt(tx, now);
    if (week.kind !== "open") throw new CaptureError("capture_closed");
    const row = await tx.maybeOne<{ id: string }>(
      `insert into public.week_markers (week_id, kind, student_id, note, created_by)
       values ($1, 'ausente', $2, 'Ausente toda la semana.', $3)
       on conflict (week_id, student_id) where student_id is not null do nothing
       returning id`,
      [week.week.id, studentId, actor.id],
    );
    return { created: row !== null };
  });
}
