import { z } from "zod";

import type { StaffRole } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { promiseState } from "@/lib/replies/promise";

/**
 * Conversations between one guardian and the school about one child (migration 1001,
 * SIEWEB_REGISTER SW-06). Pure: the inputs, the words and the order of the list. Who reads
 * what is decided in the database.
 */
export const TOPICS = {
  aprendizaje: "Aprendizaje",
  asistencia: "Asistencia",
  bienestar: "Bienestar",
  convivencia: "Convivencia",
  otro: "Otro tema",
} as const;
export type Topic = keyof typeof TOPICS;

const message = z
  .string()
  .trim()
  .min(1, "Escriba el mensaje.")
  .max(2000, "El mensaje: hasta 2000 letras.");

export const openInput = z.object({
  studentId: z.uuid("Elija de quién quiere hablar."),
  topic: z.enum(Object.keys(TOPICS) as [Topic, ...Topic[]], "Elija el tema."),
  subject: z.string().trim().min(3, "Escriba el asunto.").max(100, "El asunto: hasta 100 letras."),
  body: message,
});
export type OpenInput = z.infer<typeof openInput>;

export const replyInput = z.object({ id: z.uuid(), body: message });

/** An internal note: for the whole team of the case, or for one person; or a review. */
export const noteInput = z.object({
  id: z.uuid(),
  body: message,
  /** «equipo», «solo:<staff>» or «revision:<staff>». */
  to: z.string().transform((value, ctx) => {
    const [kind, staff] = value.split(":");
    if (kind === "equipo") return { kind: "equipo" as const };
    const id = z.uuid().safeParse(staff);
    if (id.success && (kind === "solo" || kind === "revision"))
      return { kind, staff: id.data } as const;
    ctx.addIssue({ code: "custom", message: "Elija quién lee la nota." });
    return z.NEVER;
  }),
  answers: z.uuid().nullable(),
});
export type NoteInput = z.infer<typeof noteInput>;

export const inviteInput = z.object({
  id: z.uuid(),
  staffId: z.uuid("Elija a quién invita."),
  history: z.enum(["todo", "desde_ahora"]),
  note: z.string().trim().max(2000),
});

export interface Person {
  id: string;
  name: string;
  role: StaffRole;
  tutor: boolean;
  joinedAt: Date;
  leftAt: Date | null;
}

export interface Message {
  id: string;
  internal: boolean;
  fromFamily: boolean;
  authorId: string;
  author: string;
  body: string;
  at: Date;
  /** Internal: the only readers besides the author; null: the case's team. */
  onlyFor: string[] | null;
  /** Internal: the review it asks of someone, or answers. */
  asksId: string | null;
  asks: string | null;
  answersId: string | null;
}

export interface ConversationHead {
  id: string;
  studentId: string;
  student: string;
  firstName: string;
  section: string;
  guardian: string;
  topic: Topic;
  subject: string;
  open: boolean;
  waitingOn: "colegio" | "familia" | null;
  waitingSince: Date | null;
  lastAt: Date;
}

const ROLE: Record<StaffRole, string> = {
  tutor: "Docente",
  teacher: "Docente",
  coordinator: "Coordinación",
  psychology: "Psicología",
  leadership: "Dirección",
  admin: "Oficina",
  honest_manager: "Honest",
  kitchen: "Honest",
  distribution: "Honest",
};

export function roleWords(p: Pick<Person, "role" | "tutor">): string {
  return p.tutor ? "Tutoría" : ROLE[p.role];
}

/** Where the 24-hour promise stands, in the staff's words. */
export function waitingWords(c: ConversationHead, now: Date): { words: string; late: boolean } {
  if (!c.open) return { words: "Cerrada", late: false };
  if (c.waitingOn !== "colegio" || !c.waitingSince)
    return { words: "Le toca a la familia", late: false };
  const p = promiseState(c.waitingSince, false, now);
  if (p.kind === "overdue") return { words: "Pasó las 24 horas", late: true };
  if (p.kind === "due_soon") return { words: "Vence hoy", late: true };
  return { words: "Espera respuesta", late: false };
}

/** The same state for the family: whose turn it is, and until when the school has. */
export function familyWaitingWords(c: ConversationHead): string {
  if (!c.open) return "Cerrada. Puede escribir de nuevo cuando lo necesite.";
  if (c.waitingOn === "colegio" && c.waitingSince)
    return `El colegio le responde antes del ${formatDateTime(new Date(c.waitingSince.getTime() + 24 * 3_600_000)).replace(/^./, (x) => x.toLowerCase())}`;
  return "El colegio ya respondió";
}

/** What waits for the school first, the oldest wait first; then the latest; closed last. */
export function orderForStaff<T extends ConversationHead & { review: boolean }>(
  list: readonly T[],
): T[] {
  const rank = (c: T) => (!c.open ? 3 : c.review ? 0 : c.waitingOn === "colegio" ? 1 : 2);
  return [...list].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === 1
        ? a.waitingSince!.getTime() - b.waitingSince!.getTime()
        : b.lastAt.getTime() - a.lastAt.getTime()),
  );
}

/** The reviews still waiting for an answer from `staffId`. */
export function pendingReviews(messages: readonly Message[], staffId: string): Message[] {
  return messages.filter(
    (m) => m.asksId === staffId && !messages.some((x) => x.answersId === m.id),
  );
}
