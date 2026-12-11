/** Shapes of the change feed, shared by the server (changes.ts) and the client (client.ts). */
export const CHANGE_KINDS = [
  "asistencia",
  "evidencia",
  "resultado",
  "evento",
  "ventana_estado",
  "ventana_aprobada",
  "ventana_entregada",
  "respuesta",
] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

export interface Change {
  /** Monotonic id (a bigint, as a string). */
  id: string;
  kind: ChangeKind;
  /** The changed record: attendance, learning_evidence, learning_results, school_events,
   *  windows (ventana_estado, ventana_entregada), approvals or replies. */
  entityId: string;
  studentId: string | null;
  sectionId: string | null;
  /** ISO instant of the write. */
  at: string;
}

export interface ChangesPage {
  cursor: string;
  changes: Change[];
  more: boolean;
}
