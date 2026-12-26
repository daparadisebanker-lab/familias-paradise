import { z } from "zod";

/** Bienestar's inputs (migration 1006): checked here, and again by the database. */
export const noteInput = z.object({
  caseId: z.uuid(),
  body: z.string().trim().min(3, "Escriba la nota.").max(2000, "La nota: hasta 2000 letras."),
});
export const followupInput = z.object({
  caseId: z.uuid(),
  what: z
    .string()
    .trim()
    .min(3, "Escriba qué hará.")
    .max(160, "Hasta 160 letras. El detalle va en una nota."),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elija el día."),
});
export const openInput = z.object({
  studentId: z.uuid(),
  origin: z.enum(["derivacion", "conversacion"]),
  originId: z.uuid(),
});
export type OpenInput = z.infer<typeof openInput>;

export interface Followup {
  id: string;
  caseId: string;
  student: string;
  section: string;
  what: string;
  dueOn: string;
  doneAt: Date | null;
}
export type Due = "vencido" | "hoy" | "por_venir";
export const dueOf = (f: Pick<Followup, "dueOn">, today: string): Due =>
  f.dueOn < today ? "vencido" : f.dueOn === today ? "hoy" : "por_venir";
