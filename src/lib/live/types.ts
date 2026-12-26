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
  // 0040 (v2 §6, the live demo):
  "conversacion",
  "ventana_retirada",
  "ascend",
  "hilo",
  "demo",
  // 1003 (administration modules, SIEWEB_REGISTER batch 1):
  "comunicado",
  "comunicado_interno",
  "mensaje",
  "caso",
  "horario",
  // 1005 (syllabi, SW-08):
  "silabo",
] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

export interface Change {
  /** Monotonic id (a bigint, as a string). */
  id: string;
  kind: ChangeKind;
  /** The changed record: attendance, learning_evidence, learning_results, school_events,
   *  windows (ventana_estado, ventana_entregada, ventana_retirada), approvals, replies,
   *  conversation_requests, ascend_records, thread_patterns, announcements (comunicado,
   *  comunicado_interno), conversation_messages (mensaje), conversations (caso),
   *  timetables (horario), syllabus_bimesters (silabo), or (demo) the demo student. */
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
