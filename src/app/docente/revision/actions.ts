"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { ZodError } from "zod";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { errorCode, log } from "@/lib/log";
import { formatDateTime } from "@/lib/format";
import { processReviewRequest } from "@/lib/drafting/pipeline";
import { requestClock } from "@/lib/request-clock";
import {
  acceptSuggestion,
  approveBulk,
  approveOne,
  discardWindow,
  editWindow,
  markHardWeek,
  requestRerecord,
  ReviewError,
  saveHardWeek,
  startHardWeek,
} from "@/lib/review/service";

/**
 * Server actions of the Friday review. Each one re-checks the actor (the layout guard is
 * not enough), validates its input with zod inside the service, runs under withActor, and
 * answers in the screen's own words. Nothing here trusts what the button claimed.
 */
export type ActionResult =
  { ok: true; message: string; extra?: Record<string, string> } | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  stale:
    "Esta ventana cambió desde que usted la abrió. La mostramos de nuevo: revísela antes de seguir.",
  not_editable: "Esta ventana ya no se puede cambiar.",
  not_found: "No encontramos esa ventana en su sección.",
  no_suggestion: "Esta observación no trae un texto para aceptar. Edítela o vuelva a grabar.",
  invalid: "Revise los campos marcados.",
  names_student:
    "El texto nombra a otro estudiante. Quítelo: una ventana nunca nombra a otros estudiantes.",
};

async function run<T>(
  name: string,
  fn: () => Promise<T>,
  ok: (r: T) => ActionResult,
): Promise<ActionResult> {
  try {
    const result = await fn();
    refresh();
    return ok(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? MESSAGES.invalid! };
    }
    if (error instanceof ReviewError)
      return { ok: false, message: MESSAGES[error.code] ?? MESSAGES.invalid! };
    const code = errorCode(error);
    log.warn("review.action_failed", { action: name, errorCode: code });
    if (/approval_stale/.test(String((error as Error).message)))
      return { ok: false, message: MESSAGES.stale! };
    return {
      ok: false,
      message: "No pudimos guardar el cambio. Intente de nuevo; lo que ya aprobó sigue aprobado.",
    };
  }
}

const staff = () => requireStaff(AREA_ROLES.docente);
const now = async () => (await requestClock()).now();

/**
 * After an edit, Drafting resolves the 'revisar' request the review recorded (model layer
 * when the drafter has one). Best effort: the drafting sweep picks up anything this misses.
 */
function resolveRevisarAfter(windowId: string) {
  after(async () => {
    try {
      await processReviewRequest(windowId, { trigger: "review" });
    } catch (error) {
      log.error("review.revisar_after.failed", error, { windowId });
    }
  });
}

const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : "");

export async function approveBulkAction(items: { windowId: string; seenHash: string }[]) {
  const actor = await staff();
  const at = await now();
  return run(
    "approve_bulk",
    () => approveBulk(actor, { items }, at),
    (r) => {
      const n = r.approved.length;
      const left = r.skipped.length;
      if (n === 0)
        return {
          ok: false,
          message: "Ninguna ventana se aprobó: cambiaron o necesitan su revisión una por una.",
        };
      const head = n === 1 ? "Una ventana aprobada." : `${n} ventanas aprobadas.`;
      const tail =
        left > 0
          ? ` ${left === 1 ? "Una cambió" : `${left} cambiaron`} o necesita su revisión: quedan en la lista.`
          : "";
      return { ok: true, message: `${head} Salen ${when(r.scheduledFor)}${tail}` };
    },
  );
}

export async function approveOneAction(windowId: string, seenHash: string) {
  const actor = await staff();
  const at = await now();
  return run(
    "approve_one",
    () => approveOne(actor, { windowId, seenHash }, at),
    (r) => {
      if (r.approved.length === 1)
        return { ok: true, message: `Aprobada. Sale ${when(r.scheduledFor)}` };
      const reason = r.skipped[0]?.reason;
      return {
        ok: false,
        message:
          reason === "stale"
            ? MESSAGES.stale!
            : reason === "flagged"
              ? "Resuelva la observación antes de aprobar."
              : reason === "names_student"
                ? MESSAGES.names_student!
                : reason === "not_approver"
                  ? "Solo el tutor de la sección, o quien coordina por delegación, aprueba esta ventana."
                  : "A esta ventana le falta el momento o la pregunta.",
      };
    },
  );
}

export async function editAction(input: {
  windowId: string;
  seenHash: string;
  moment: string;
  question: string;
  childWords?: string | null;
  tutorLine?: string | null;
  behind: { position: number; text: string }[];
}) {
  const actor = await staff();
  const at = await now();
  return run(
    "edit",
    async () => {
      const r = await editWindow(actor, input, at);
      resolveRevisarAfter(input.windowId);
      return r;
    },
    (r) => ({
      ok: true,
      message:
        (r.approvalInvalidated ? "La aprobación anterior ya no vale: la ventana cambió. " : "") +
        (r.status === "listo"
          ? "Guardado. Pasa los controles."
          : `Guardado. Queda por revisar: ${r.failures.map((f) => f.message).join(" ")}`),
    }),
  );
}

export async function acceptSuggestionAction(windowId: string, flagId: string, seenHash: string) {
  const actor = await staff();
  const at = await now();
  return run(
    "accept_suggestion",
    async () => {
      const r = await acceptSuggestion(actor, { windowId, flagId, seenHash }, at);
      resolveRevisarAfter(windowId);
      return r;
    },
    (r) => ({
      ok: true,
      message:
        r.status === "listo"
          ? "Sugerencia aceptada. Pasa los controles."
          : "Sugerencia aceptada. Aún queda algo por revisar.",
    }),
  );
}

export async function rerecordAction(windowId: string, check: string | null) {
  const actor = await staff();
  const at = await now();
  return run(
    "rerecord",
    () => requestRerecord(actor, { windowId, check }, at),
    (r) => ({
      ok: true,
      message: "Pedimos una nueva grabación de 30 segundos. Aparece en Captura.",
      extra: { studentId: r.studentId },
    }),
  );
}

export async function markHardAction(windowId: string) {
  const actor = await staff();
  const at = await now();
  return run(
    "mark_hard",
    () => markHardWeek(actor, { windowId }, at),
    () => ({ ok: true, message: "Es una semana difícil. Escríbala usted, palabra por palabra." }),
  );
}

export async function startHardAction(studentId: string, weekId: string) {
  const actor = await staff();
  return run(
    "start_hard",
    () => startHardWeek(actor, { studentId, weekId }),
    (r) => ({
      ok: true,
      message: "Es una semana difícil. Escríbala usted, palabra por palabra.",
      extra: { windowId: r.windowId },
    }),
  );
}

export async function saveHardAction(input: {
  windowId: string;
  seenHash: string;
  moment: string;
  contextLine: string | null;
  aula: string;
  propuesta: string;
  goal: { label: string; text: string; goalId: string | null } | null;
  question: string;
  guidance: string | null;
}) {
  const actor = await staff();
  const at = await now();
  return run(
    "save_hard",
    () => saveHardWeek(actor, input, at),
    (r) => ({
      ok: true,
      message: r.referred
        ? "Guardada. Psicología queda informada, según el protocolo de semana difícil."
        : "Guardada.",
    }),
  );
}

export async function discardAction(windowId: string, reason: string) {
  const actor = await staff();
  return run(
    "discard",
    () => discardWindow(actor, { windowId, reason }),
    () => ({ ok: true, message: "Descartada. Esta semana su familia no recibe ventana." }),
  );
}
