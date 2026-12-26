import { z } from "zod";

import { STAGE_LABEL, STAGES, type Stage } from "@/lib/domain/enums";
import { addDays } from "@/lib/format";

/**
 * Announcements and invitations (migration 1000, SIEWEB_REGISTER SW-03): what the school
 * tells every family, a stage or a grade. Pure: the form's rules and the words. The states
 * and who may move them live in the database (`app.announcements_guard`).
 */
export type AnnouncementStatus = "borrador" | "por_aprobar" | "aprobado" | "retirado";

/** The app pages an announcement may open. A closed list: nobody types an address. */
export const ANNOUNCEMENT_LINKS = {
  calendario: { href: "/calendario", label: "Ver el calendario" },
  mensaje: { href: "/comunicacion/nueva", label: "Escribir al colegio" },
} as const;

/** The grades a stage's audience may name (Early Years counts by age). */
export const GRADES: Record<Stage, readonly number[]> = {
  early_years: [3, 4, 5],
  global_primary: [1, 2, 3, 4, 5, 6],
  global_secondary: [1, 2, 3, 4, 5],
};

export function gradeLabel(stage: Stage, grade: number): string {
  return stage === "early_years" ? `Sala de ${grade} años` : `${grade}.º de ${STAGE_LABEL[stage]}`;
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elija las fechas.");

/** The audience as one value: «todos», «etapa:global_primary», «grado:global_primary:4». */
const audience = z.string().transform((value, ctx) => {
  const [scope, stage, grade] = value.split(":");
  if (scope === "todos") return { audience: "todos" as const, stage: null, grade: null };
  const s = STAGES.find((x) => x === stage);
  if (s && scope === "etapa") return { audience: "etapa" as const, stage: s, grade: null };
  if (s && scope === "grado" && GRADES[s].includes(Number(grade)))
    return { audience: "grado" as const, stage: s, grade: Number(grade) };
  ctx.addIssue({ code: "custom", message: "Elija a quién llega." });
  return z.NEVER;
});

export const announcementInput = z
  .object({
    kind: z.enum(["comunicado", "invitacion"]),
    title: z.string().trim().min(3, "Escriba un título.").max(80, "El título: hasta 80 letras."),
    body: z
      .string()
      .trim()
      .min(10, "Escriba el texto que leerán las familias.")
      .max(600, "El texto: hasta 600 letras."),
    to: audience,
    from: day,
    until: day,
    link: z.enum(["", "calendario", "mensaje"]),
  })
  .refine((d) => d.until >= d.from, "El último día va después del primero.")
  .refine((d) => d.until <= addDays(d.from, 60), "Puede mostrarse hasta 60 días.");
export type AnnouncementInput = z.infer<typeof announcementInput>;

export interface Announcement {
  id: string;
  kind: "comunicado" | "invitacion";
  title: string;
  body: string;
  audience: "todos" | "etapa" | "grado";
  stage: Stage | null;
  grade: number | null;
  from: string;
  until: string;
  actionLabel: string | null;
  actionHref: string | null;
}

export interface StaffAnnouncement extends Announcement {
  status: AnnouncementStatus;
  version: number;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  returnNote: string | null;
  example: boolean;
  seen: number;
}

export function audienceWords(a: Pick<Announcement, "audience" | "stage" | "grade">): string {
  if (a.audience === "todos") return "Todas las familias";
  if (a.audience === "etapa") return `Familias de ${STAGE_LABEL[a.stage!]}`;
  return `Familias de ${gradeLabel(a.stage!, a.grade!)}`;
}

export function audienceValue(a: Pick<Announcement, "audience" | "stage" | "grade">): string {
  return [a.audience, a.stage, a.grade].filter((x) => x !== null).join(":");
}

export const KIND_LABEL = { comunicado: "Comunicado", invitacion: "Invitación" } as const;

/** Where an announcement stands for the staff's list, on the day `today` (Lima). */
export type AnnouncementGroup = "por_aprobar" | "borrador" | "en_curso" | "programado" | "anterior";
export function groupOf(
  a: Pick<StaffAnnouncement, "status" | "from" | "until">,
  today: string,
): AnnouncementGroup {
  if (a.status === "por_aprobar" || a.status === "borrador") return a.status;
  if (a.status === "retirado" || a.until < today) return "anterior";
  return a.from > today ? "programado" : "en_curso";
}
