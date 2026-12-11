import type { DraftedBy, StageVariant, WindowStatus } from "./enums";

/**
 * The window state machine (spec §3) as an explicit transition table.
 *
 *   sin_momento → capturado → transcrito → borrador → (marcado | listo) → aprobado
 *     → programado → entregado → abierto → respondido
 *   borrador | marcado | listo → capturado: a re-recording asked for in the review
 *   side states: dificil (tutor writes; no automatic draft), descartado, fallido
 *
 * The database holds the same table (app.window_transitions, migration 0004) and enforces
 * it with a trigger; tests/domain/window-state.test.ts fails if the two differ. This module
 * lets the UI and the pipeline ask "may I?" before trying, with a reason in plain words.
 */
export const WINDOW_TRANSITIONS: Readonly<Record<WindowStatus, readonly WindowStatus[]>> = {
  sin_momento: ["capturado", "dificil", "descartado"],
  capturado: ["transcrito", "dificil", "descartado"],
  transcrito: ["borrador", "dificil", "descartado"],
  // → capturado: a re-recording answering a 'regrabar' request restarts the pipeline (0200).
  borrador: ["marcado", "listo", "dificil", "descartado", "capturado"],
  marcado: ["listo", "borrador", "dificil", "descartado", "capturado"],
  listo: ["aprobado", "marcado", "borrador", "dificil", "descartado", "capturado"],
  dificil: ["aprobado", "descartado"],
  aprobado: ["programado", "borrador", "dificil", "descartado"],
  programado: ["entregado", "fallido", "borrador", "dificil", "descartado"],
  fallido: ["programado", "entregado", "borrador", "descartado"],
  entregado: ["abierto", "respondido", "descartado"],
  abierto: ["respondido", "descartado"],
  respondido: ["descartado"],
  descartado: [],
};

/** States a window may hold only with an approval record matching its current content. */
export const APPROVAL_REQUIRED: ReadonlySet<WindowStatus> = new Set([
  "aprobado",
  "programado",
  "fallido",
  "entregado",
  "abierto",
  "respondido",
]);

/** States in which a family can see the window. */
export const DELIVERED: ReadonlySet<WindowStatus> = new Set(["entregado", "abierto", "respondido"]);

/** States the tutor can still edit (content is locked once delivered). */
export const EDITABLE: ReadonlySet<WindowStatus> = new Set([
  "sin_momento",
  "capturado",
  "transcrito",
  "borrador",
  "marcado",
  "listo",
  "dificil",
  "aprobado",
  "programado",
  "fallido",
]);

export interface TransitionContext {
  stageVariant: StageVariant;
  draftedBy: DraftedBy | null;
  /** An approval exists whose content hash equals the window's current content hash. */
  hasValidApproval: boolean;
  /** Unresolved quality flags on the window. */
  openFlags: number;
  /** Who is asking for the transition. */
  by: "pipeline" | "staff" | "student" | "system";
  /** Required to withdraw a delivered window. */
  reason?: string | null;
}

export type GuardResult = { ok: true } | { ok: false; code: GuardCode; message: string };

export type GuardCode =
  | "invalid_transition"
  | "approval_required"
  | "open_flags"
  | "dificil_no_automatic_draft"
  | "reason_required"
  | "not_allowed_for_actor";

const deny = (code: GuardCode, message: string): GuardResult => ({ ok: false, code, message });

export function canTransition(from: WindowStatus, to: WindowStatus): boolean {
  return WINDOW_TRANSITIONS[from].includes(to);
}

/**
 * Decide whether `from → to` is allowed in this context. Messages are written for staff
 * (Spanish, "usted"), so the review screen can show them as they are.
 */
export function guardTransition(
  from: WindowStatus,
  to: WindowStatus,
  ctx: TransitionContext,
): GuardResult {
  if (!canTransition(from, to)) {
    return deny("invalid_transition", `No se puede pasar de «${from}» a «${to}».`);
  }

  // A hard week never receives an automatic draft (brief rule 6, spec §5). The pipeline may
  // route a capture *to* dificil (sensitive topic); it may do nothing else with one.
  const isHardWeek = ctx.stageVariant === "dificil" || from === "dificil";
  if (ctx.by === "pipeline" && isHardWeek && to !== "dificil") {
    return deny(
      "dificil_no_automatic_draft",
      "Una semana difícil no lleva borrador automático: el Momento lo escribe su tutor.",
    );
  }
  if (to === "dificil" && ctx.draftedBy === "pipeline") {
    // The caller must clear the automatic draft (drafted_by = staff) when marking a hard week.
    return deny(
      "dificil_no_automatic_draft",
      "Al marcarlo como semana difícil se descarta el borrador automático.",
    );
  }

  // Only people approve, and only with an approval record that matches the content.
  if (APPROVAL_REQUIRED.has(to)) {
    if (to === "aprobado" && ctx.by !== "staff") {
      return deny("not_allowed_for_actor", "Solo su tutor puede aprobar un Momento.");
    }
    if (!ctx.hasValidApproval) {
      return deny(
        "approval_required",
        "Falta la aprobación de su tutor para esta versión del Momento.",
      );
    }
  }
  if (to === "aprobado" && ctx.openFlags > 0) {
    return deny("open_flags", "Resuelva las observaciones antes de aprobar.");
  }

  if (to === "descartado" && DELIVERED.has(from) && !ctx.reason?.trim()) {
    return deny("reason_required", "Indique por qué se retira un Momento ya entregado.");
  }

  return { ok: true };
}

/** Status a window returns to when its content is edited after approval (spec §6). */
export function statusAfterEdit(current: WindowStatus, stageVariant: StageVariant): WindowStatus {
  if (!APPROVAL_REQUIRED.has(current) || DELIVERED.has(current)) return current;
  return stageVariant === "dificil" ? "dificil" : "borrador";
}
