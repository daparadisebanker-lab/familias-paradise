/**
 * Enumerations shared by the database (supabase/migrations/0001_foundations.sql) and the
 * application. tests/domain/enums.test.ts fails if the two drift apart.
 */
export const STAGES = ["early_years", "global_primary", "global_secondary"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_VARIANTS = [...STAGES, "dificil"] as const;
export type StageVariant = (typeof STAGE_VARIANTS)[number];

/** data-stage attribute values used by design/tokens.css. */
export const STAGE_ATTR: Record<Stage, "early-years" | "global-primary" | "global-secondary"> = {
  early_years: "early-years",
  global_primary: "global-primary",
  global_secondary: "global-secondary",
};

/** Programme names exactly as families read them (PRODUCT_BRIEF, DESIGN_GUIDE §6). */
export const STAGE_LABEL: Record<Stage, string> = {
  early_years: "Early Years",
  global_primary: "Global Primary",
  global_secondary: "Global Secondary",
};

export const SUBJECT_KINDS = ["guardian", "staff", "student"] as const;
export type SubjectKind = (typeof SUBJECT_KINDS)[number];

export const CONSENT_KINDS = ["datos", "imagen", "voz", "whatsapp"] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

export const WINDOW_STATUSES = [
  "sin_momento",
  "capturado",
  "transcrito",
  "borrador",
  "marcado",
  "listo",
  "aprobado",
  "programado",
  "entregado",
  "abierto",
  "respondido",
  "dificil",
  "descartado",
  "fallido",
] as const;
export type WindowStatus = (typeof WINDOW_STATUSES)[number];

export const DRAFTED_BY = ["pipeline", "staff", "student"] as const;
export type DraftedBy = (typeof DRAFTED_BY)[number];

export const BEHIND_KINDS = [
  "aprendizaje",
  "mapa",
  "valor",
  "ascend",
  "aula",
  "propuesta",
] as const;
export type BehindKind = (typeof BEHIND_KINDS)[number];

export const PDP_QUESTIONS = ["ser", "oficio", "caracter", "contribucion"] as const;
export type PdpQuestion = (typeof PDP_QUESTIONS)[number];
export const PDP_LABEL: Record<PdpQuestion, string> = {
  ser: "Ser",
  oficio: "Oficio",
  caracter: "Carácter",
  contribucion: "Contribución",
};

export const WINDOW_CHECKS = [
  "hecho_concreto",
  "aprendizaje_vinculado",
  "pregunta_abierta",
  "otro_estudiante",
  "tema_sensible",
] as const;
export type WindowCheck = (typeof WINDOW_CHECKS)[number];

export const CHANNELS = ["whatsapp", "email"] as const;
export type Channel = (typeof CHANNELS)[number];

export const DELIVERY_STATUSES = ["pendiente", "enviado", "entregado", "fallido"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const WEEK_MARKER_KINDS = ["ausente", "sin_clases_seccion"] as const;
export type WeekMarkerKind = (typeof WEEK_MARKER_KINDS)[number];

export const SUBMISSION_STATUSES = ["borrador", "enviado", "usado", "retirado"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const JOB_STATUSES = ["running", "succeeded", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const MAPA_PROGRESS = ["en_inicio", "en_desarrollo", "consolidado"] as const;
export type MapaProgress = (typeof MAPA_PROGRESS)[number];
export const MAPA_PROGRESS_LABEL: Record<MapaProgress, string> = {
  en_inicio: "en inicio",
  en_desarrollo: "en desarrollo",
  consolidado: "consolidado",
};
