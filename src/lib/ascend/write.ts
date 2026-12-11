import { z } from "zod";

import { withActor, type Actor } from "@/lib/db";
import { limaDateKey } from "@/lib/format";

import {
  ASCEND_LIMITS,
  ASCEND_ROUTES,
  ASCEND_STEP_KEYS,
  STUDENT_KINDS,
  TUTOR_KINDS,
} from "./model";

/**
 * Paradise Ascend writes (migration 0010), validated here and decided by the database: the
 * insert policy lets a student note only their own decisions and questions, and a tutor
 * record conversations, explorations and evidence only for the sections they tutor, in
 * their own name. The guard refuses anyone outside Global Secondary and a route on a step
 * that does not compare routes. Records are append-only.
 */

const note = z
  .string()
  .trim()
  .min(1, "Escriba una frase.")
  .max(ASCEND_LIMITS.note, `Hasta ${ASCEND_LIMITS.note} caracteres.`);
const route = z
  .union([z.enum(ASCEND_ROUTES), z.literal(""), z.null()])
  .optional()
  .transform((v) => v || null);

export const studentNoteSchema = z.object({
  step: z.enum(ASCEND_STEP_KEYS),
  kind: z.enum(STUDENT_KINDS),
  route,
  note,
});
export type StudentNoteInput = z.input<typeof studentNoteSchema>;

export const tutorRecordSchema = z.object({
  studentId: z.uuid(),
  step: z.enum(ASCEND_STEP_KEYS),
  kind: z.enum(TUTOR_KINDS),
  route,
  note,
  occurredOn: z.iso.date().optional(),
});
export type TutorRecordInput = z.input<typeof tutorRecordSchema>;

/** The student notes a decision or an open question, today. */
export async function noteForMyself(
  actor: Actor,
  now: Date,
  input: StudentNoteInput,
): Promise<void> {
  if (actor.kind !== "student") throw new Error("forbidden: students only");
  const v = studentNoteSchema.parse(input);
  await withActor(actor, (tx) =>
    tx.query(
      `insert into public.ascend_records (student_id, step_key, kind, route, note, occurred_on, by_student)
       values ($1, $2, $3::public.ascend_kind, $4::public.ascend_route, $5, $6::date, true)`,
      [actor.id, v.step, v.kind, v.route, v.note, limaDateKey(now)],
    ),
  );
}

/** The tutor records a conversation, an exploration or a piece of evidence. */
export async function recordForStudent(
  actor: Actor,
  now: Date,
  input: TutorRecordInput,
): Promise<void> {
  if (actor.kind !== "staff") throw new Error("forbidden: staff only");
  const v = tutorRecordSchema.parse(input);
  const today = limaDateKey(now);
  const on = v.occurredOn && v.occurredOn <= today ? v.occurredOn : today;
  await withActor(actor, (tx) =>
    tx.query(
      `insert into public.ascend_records (student_id, step_key, kind, route, note, occurred_on, staff_id, by_student)
       values ($1, $2, $3::public.ascend_kind, $4::public.ascend_route, $5, $6::date, $7, false)`,
      [v.studentId, v.step, v.kind, v.route, v.note, on, actor.id],
    ),
  );
}

/** Spanish copy for the database's refusals (logs keep the code, never the text). */
export function ascendErrorCopy(error: unknown): string | null {
  const m = error instanceof Error ? error.message : String(error);
  if (m.includes("ascend_route_not_on_step"))
    return "Este paso no compara rutas. Deje la ruta en blanco.";
  if (m.includes("ascend_global_secondary_only"))
    return "Paradise Ascend es parte de Global Secondary.";
  if (/row-level security|permission denied|forbidden/i.test(m))
    return "No puede registrar esto para este estudiante.";
  return null;
}
