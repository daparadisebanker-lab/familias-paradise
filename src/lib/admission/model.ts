import { z } from "zod";

import { STAGES, type Stage } from "@/lib/domain/enums";
import { formatLongDate, formatTime, limaDateKey, type DateInput } from "@/lib/format";

/**
 * Admission: a private invitation before the visit, and the first Momento after it. Pure: the
 * words, the states and the inputs; the database keeps the rules (migration 1008).
 */

/** The text a family accepts. Provisional until counsel confirms it (BACKLOG L-02). */
export const ADMISSION_CONSENT = {
  version: "admision-2026-12-30-provisional",
  text: (child: string) =>
    `Autorizo que el colegio escriba un Momento sobre ${child} con lo que vea en la visita. Solo lo leerán ustedes y el equipo de admisión.`,
};

/** How long after the visit everything is kept, then deleted. */
export const KEEP_DAYS = 90;

const LEVELS: { stage: Stage; level: number }[] = [
  ...[3, 4, 5].map((level) => ({ stage: "early_years" as const, level })),
  ...[1, 2, 3, 4, 5, 6].map((level) => ({ stage: "global_primary" as const, level })),
  ...[1, 2, 3, 4, 5].map((level) => ({ stage: "global_secondary" as const, level })),
];

export function levelLabel(stage: Stage, level: number): string {
  if (stage === "early_years") return `Sala de ${level} años`;
  return `${level}.º de ${stage === "global_primary" ? "primaria" : "secundaria"}`;
}

export const LEVEL_OPTIONS = LEVELS.map((l) => ({
  value: `${l.stage}:${l.level}`,
  label: levelLabel(l.stage, l.level),
  stage: l.stage,
}));

export interface PathStep {
  stage: Stage;
  level: number;
  label: string;
  /** The school year the child would be in it; null for the grades before the first one. */
  year: number | null;
}

/** The fourteen grades of the school, with the year this child would be in each. */
export function schoolPath(stage: Stage, level: number, entryYear: number): PathStep[] {
  const start = LEVELS.findIndex((l) => l.stage === stage && l.level === level);
  if (start < 0) throw new Error("admission_level_unknown");
  return LEVELS.map((l, i) => ({
    ...l,
    label: levelLabel(l.stage, l.level),
    year: i < start ? null : entryYear + i - start,
  }));
}

export const MOMENT_STATUSES = ["borrador", "en_revision", "aprobado"] as const;
export type MomentStatus = (typeof MOMENT_STATUSES)[number];

export interface MomentWords {
  moment: string;
  childWords: string | null;
  behind: string;
  question: string;
}

/** What the family's page shows. */
export type FamilyPhase = "antes" | "pasada" | "despues" | "momento";

export function familyPhase(
  i: { visitAt: Date; visitedAt: Date | null; approved: boolean },
  now: Date,
): FamilyPhase {
  if (i.approved) return "momento";
  if (i.visitedAt) return "despues";
  return limaDateKey(i.visitAt) < limaDateKey(now) ? "pasada" : "antes";
}

/** Where an invitation waits, for the team. */
export type TeamStep = "por_visitar" | "por_escribir" | "por_aprobar" | "entregado" | "sin_momento";

export function teamStep(i: {
  visitedAt: Date | null;
  consentAt: Date | null;
  moment: { status: MomentStatus } | null;
}): TeamStep {
  const status = i.moment?.status;
  if (status === "aprobado") return "entregado";
  if (status === "en_revision") return "por_aprobar";
  if (!i.visitedAt) return "por_visitar";
  return i.consentAt ? "por_escribir" : "sin_momento";
}

/** What the approver looks for; the words stand beside the button. */
export const APPROVAL_CHECKS = [
  "Cuenta algo que pasó en la visita, no un elogio.",
  "No nombra a otro niño.",
  "No promete una vacante, una beca ni un resultado.",
];

/** The three messages a person sends from their own WhatsApp. No name of the child in them. */
export const inviteMessage = (family: string, visitAt: DateInput, url: string) =>
  `Familia ${family}, le escribimos de Paradise International College. Los esperamos el ${formatLongDate(visitAt)} a las ${formatTime(visitAt)} Preparamos esta invitación para ustedes: ${url}`;
export const consentMessage = (family: string, url: string) =>
  `Familia ${family}, gracias por visitarnos. Si lo desean, podemos escribirles algo que vimos ese día. Ustedes lo deciden aquí: ${url}`;
export const momentMessage = (family: string, url: string) =>
  `Familia ${family}, gracias por visitarnos. Escribimos algo que vimos ese día. Está en su invitación: ${url}`;

const words = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, message);

export const inviteInput = z.object({
  familyName: words(2, 60, "Escriba el apellido de la familia."),
  childName: words(2, 40, "Escriba el nombre del niño o la niña, sin apellidos."),
  grade: z
    .string()
    .refine((v) => LEVEL_OPTIONS.some((o) => o.value === v), "Elija el grado.")
    .transform((v) => {
      const [stage, level] = v.split(":");
      return { stage: z.enum(STAGES).parse(stage), level: Number(level) };
    }),
  entryYear: z.coerce.number().int().min(2026).max(2100),
  day: z.iso.date("Elija el día de la visita."),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elija la hora de la visita."),
  hostId: z.uuid("Elija quién recibe a la familia."),
});
export type InviteInput = z.infer<typeof inviteInput>;

export const momentInput = z.object({
  id: z.uuid(),
  moment: words(20, 400, "Cuente lo que vio, entre 20 y 400 letras."),
  childWords: z
    .string()
    .trim()
    .max(200, "Las palabras del niño: hasta 200 letras.")
    .transform((v) => v.replace(/^[«"“]+|[»"”]+$/g, "").trim() || null),
  behind: words(10, 240, "Diga qué muestra, entre 10 y 240 letras."),
  question: words(8, 160, "Escriba la pregunta para casa, entre 8 y 160 letras.").transform((v) =>
    v.replace(/^[«"“]+|[»"”]+$/g, "").trim(),
  ),
  does: z.enum(["guardar", "enviar"]),
});
export type MomentInput = z.infer<typeof momentInput>;

export const returnInput = z.object({
  id: z.uuid(),
  note: words(3, 400, "Diga qué falta, para que quien escribe pueda corregirlo."),
});

export const familyInput = z.object({
  words: z
    .string()
    .trim()
    .max(280, "Hasta 280 letras.")
    .transform((v) => (v.length < 2 ? null : v)),
  consent: z.literal("si").optional(),
});
