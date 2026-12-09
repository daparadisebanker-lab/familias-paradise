import { CONSENT_KINDS, type ConsentKind } from "@/lib/domain/enums";

/**
 * Pure consent logic (E1-07), shared by the first-access step, /cuenta and the guard.
 * No database access here: callers load the rows under withActor and pass them in.
 */

/** Interface labels for each kind. Not legal wording: the texts live in consent_documents. */
export const CONSENT_LABEL: Record<ConsentKind, { title: string; what: string }> = {
  datos: {
    title: "Datos de su hijo",
    what: "Que el colegio registre lo que observa de su hijo y se lo muestre en esta aplicación.",
  },
  imagen: {
    title: "Fotos",
    what: "Fotos de su hijo o de su trabajo en su ventana. Sin esta autorización, no se toman.",
  },
  voz: {
    title: "Voz",
    what: "Grabaciones de la voz de su hijo en su ventana. Sin esta autorización, no se graban.",
  },
  whatsapp: {
    title: "Avisos por WhatsApp",
    what: "Un mensaje con el enlace cuando llega una ventana. Sin esta autorización, le avisamos por correo.",
  },
};

/** Kinds without which the family area cannot be shown. */
export const REQUIRED_KINDS: readonly ConsentKind[] = ["datos"];

export type ConsentState =
  /** Active grant on the version in force. */
  | "otorgado"
  /** Active grant on an older text: still in effect, but the guardian must review the new one. */
  | "por_renovar"
  | "denegado"
  | "retirado"
  | "sin_respuesta";

export interface GrantRow {
  student_id: string;
  kind: ConsentKind;
  version: string;
  granted_at: Date;
  revoked_at: Date | null;
}

export interface DecisionRow {
  student_id: string;
  kind: ConsentKind;
  version: string;
  decision: "otorgado" | "denegado" | "retirado";
  decided_at: Date;
}

export interface ConsentCell {
  studentId: string;
  kind: ConsentKind;
  /** Version in force today, or null when no text is published for this kind. */
  currentVersion: string | null;
  state: ConsentState;
  /** Version of the active grant, if any. */
  grantedVersion: string | null;
  since: Date | null;
}

/** State of one child × kind from the guardian's own grants and decisions. */
export function cellState(input: {
  studentId: string;
  kind: ConsentKind;
  currentVersion: string | null;
  grants: readonly GrantRow[];
  decisions: readonly DecisionRow[];
}): ConsentCell {
  const { studentId, kind, currentVersion } = input;
  const active = input.grants.find(
    (g) => g.student_id === studentId && g.kind === kind && g.revoked_at === null,
  );
  const base = { studentId, kind, currentVersion };
  if (active) {
    const fresh = currentVersion === null || active.version === currentVersion;
    return {
      ...base,
      state: fresh ? "otorgado" : "por_renovar",
      grantedVersion: active.version,
      since: active.granted_at,
    };
  }
  const mine = [...input.decisions]
    .filter((d) => d.student_id === studentId && d.kind === kind)
    .sort((a, b) => b.decided_at.getTime() - a.decided_at.getTime());
  // A "no" counts for the text it answered; when the text changes, it is asked again.
  const onCurrent = mine.find((d) => currentVersion === null || d.version === currentVersion);
  if (onCurrent && onCurrent.decision !== "otorgado") {
    return {
      ...base,
      state: onCurrent.decision,
      grantedVersion: null,
      since: onCurrent.decided_at,
    };
  }
  return { ...base, state: "sin_respuesta", grantedVersion: null, since: null };
}

export interface ConsentMatrixInput {
  studentIds: readonly string[];
  currentVersions: Partial<Record<ConsentKind, string | null>>;
  grants: readonly GrantRow[];
  decisions: readonly DecisionRow[];
  /** Kinds that do not apply to this guardian (WhatsApp without a phone on file). */
  notApplicable?: readonly ConsentKind[];
}

export function consentMatrix(input: ConsentMatrixInput): ConsentCell[] {
  const cells: ConsentCell[] = [];
  for (const studentId of input.studentIds) {
    for (const kind of CONSENT_KINDS) {
      if (input.notApplicable?.includes(kind)) continue;
      const currentVersion = input.currentVersions[kind] ?? null;
      if (currentVersion === null) continue; // nothing published: nothing to ask
      cells.push(
        cellState({
          studentId,
          kind,
          currentVersion,
          grants: input.grants,
          decisions: input.decisions,
        }),
      );
    }
  }
  return cells;
}

/**
 * Cells the guardian must answer before seeing any window: anything unanswered or on an
 * older text, and every required kind that is not granted.
 */
export function pendingCells(cells: readonly ConsentCell[]): ConsentCell[] {
  return cells.filter(
    (c) =>
      c.state === "sin_respuesta" ||
      c.state === "por_renovar" ||
      (REQUIRED_KINDS.includes(c.kind) && c.state !== "otorgado"),
  );
}
