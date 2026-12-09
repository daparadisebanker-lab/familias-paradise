import { z } from "zod";

import { withActor } from "@/lib/db";
import type { MapaProgress, PdpQuestion, Stage } from "@/lib/domain/enums";

import type { StudentRef } from "./submissions";

/**
 * E9-03: what the student shares from the Mapa Personal, goal by goal. Families (and, later,
 * the assistant) read mapa_goals only where shared_with_family is true: the policy in
 * migration 0006 decides, and tests/student/goals.test.ts checks it at the database level.
 */
export interface StudentGoal {
  id: string;
  question: PdpQuestion;
  text: string;
  progress: MapaProgress;
  shared_with_family: boolean;
  updated_at: Date;
}

/** "Mi camino" in Early Years, "Mapa Personal" elsewhere (display only). */
export function mapaName(stage: Stage | string): string {
  return stage === "early_years" ? "Mi camino" : "Mapa Personal";
}

/** The guiding sentence of each question of the Programa de Desarrollo Personal Paradise. */
export const PDP_PROMPT: Record<PdpQuestion, string> = {
  ser: "¿Quién soy y cómo me cuido?",
  oficio: "¿En qué me estoy volviendo bueno?",
  caracter: "¿Qué defiendo?",
  contribucion: "¿A quién sirve lo que hago?",
};

const ORDER: PdpQuestion[] = ["ser", "oficio", "caracter", "contribucion"];

export async function myGoals(actor: StudentRef): Promise<StudentGoal[]> {
  const rows = await withActor(actor, (tx) =>
    tx.query<StudentGoal & Record<string, unknown>>(
      `select id, question, text, progress, shared_with_family, updated_at
         from public.mapa_goals where student_id = $1 order by created_at`,
      [actor.id],
    ),
  );
  return rows.sort((a, b) => ORDER.indexOf(a.question) - ORDER.indexOf(b.question));
}

export const shareInput = z.object({ goalId: z.uuid(), shared: z.boolean() });

/** Share or stop sharing one goal. Returns false when the goal is not the student's. */
export async function setGoalShared(
  actor: StudentRef,
  raw: z.input<typeof shareInput>,
): Promise<boolean> {
  const input = shareInput.parse(raw);
  const rows = await withActor(actor, (tx) =>
    tx.query(
      `update public.mapa_goals set shared_with_family = $2
        where id = $1 and student_id = $3 returning id`,
      [input.goalId, input.shared, actor.id],
    ),
  );
  return rows.length === 1;
}
