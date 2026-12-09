import { z } from "zod";

import {
  BEHIND_KINDS,
  CHANNELS,
  CONSENT_KINDS,
  DELIVERY_STATUSES,
  DRAFTED_BY,
  JOB_STATUSES,
  MAPA_PROGRESS,
  PDP_QUESTIONS,
  STAGE_VARIANTS,
  STAGES,
  SUBJECT_KINDS,
  SUBMISSION_STATUSES,
  WEEK_MARKER_KINDS,
  WINDOW_CHECKS,
  WINDOW_STATUSES,
} from "./enums";

/**
 * Zod schemas for every entity (one per table in supabase/migrations) and for the inputs
 * that write window content. Row schemas parse what the database returns; input schemas
 * validate at the boundary (server actions, route handlers, the drafting pipeline).
 * The database enforces the same limits with CHECK constraints.
 */

// ── Content limits (DESIGN_GUIDE §6, spec §4) ────────────────────────────────────────
export const LIMITS = {
  moment: 220,
  contextLine: 160,
  childWords: 160,
  behindRows: 3,
  behindText: 120,
  behindLabel: 60,
  question: 80,
  questionGuidance: 120,
  tutorLine: 160,
  photoAlt: 200,
  replyText: 1000,
  captureSeconds: 30,
  replySeconds: 60,
} as const;

const uuid = z.uuid();
const isoDate = z.iso.date();
const timestamp = z.date();
const nullableTimestamp = z.date().nullable();

/** Trimmed, non-empty text up to `max` characters (counted as the database counts them). */
export const text = (max: number, min = 1) =>
  z
    .string()
    .trim()
    .min(min)
    .refine((s) => [...s].length <= max, { message: `Máximo ${max} caracteres.` });

// ── Enums ────────────────────────────────────────────────────────────────────────────
export const stageSchema = z.enum(STAGES);
export const stageVariantSchema = z.enum(STAGE_VARIANTS);
export const windowStatusSchema = z.enum(WINDOW_STATUSES);
export const consentKindSchema = z.enum(CONSENT_KINDS);
export const behindKindSchema = z.enum(BEHIND_KINDS);
export const pdpQuestionSchema = z.enum(PDP_QUESTIONS);
export const channelSchema = z.enum(CHANNELS);

// ── People ───────────────────────────────────────────────────────────────────────────
export const staffSchema = z.object({
  id: uuid,
  display_name: z.string(),
  role: z.enum(["teacher", "tutor", "coordinator", "psychology", "leadership", "admin"]),
  active: z.boolean(),
  created_at: timestamp,
  updated_at: timestamp,
});
export type Staff = z.infer<typeof staffSchema>;

export const staffPrivateSchema = z.object({
  staff_id: uuid,
  full_name: z.string(),
  email: z.email(),
  phone_e164: z.string().nullable(),
  updated_at: timestamp,
});
export type StaffPrivate = z.infer<typeof staffPrivateSchema>;

export const sectionSchema = z.object({
  id: uuid,
  school_year: z.number().int(),
  stage: stageSchema,
  name: z.string(),
  grade_label: z.string(),
  tutor_staff_id: uuid.nullable(),
  created_at: timestamp,
});
export type Section = z.infer<typeof sectionSchema>;

export const staffSectionSchema = z.object({
  staff_id: uuid,
  section_id: uuid,
  area: z.string().nullable(),
  created_at: timestamp,
  ended_at: nullableTimestamp,
});
export type StaffSection = z.infer<typeof staffSectionSchema>;

export const studentSchema = z.object({
  id: uuid,
  first_name: z.string(),
  last_name: z.string(),
  birth_date: isoDate.nullable(),
  section_id: uuid,
  active: z.boolean(),
  created_at: timestamp,
  updated_at: timestamp,
});
export type Student = z.infer<typeof studentSchema>;

export const studentAccountSchema = z.object({
  student_id: uuid,
  email: z.email(),
  enabled_at: timestamp,
  disabled_at: nullableTimestamp,
});
export type StudentAccount = z.infer<typeof studentAccountSchema>;

export const guardianSchema = z.object({
  id: uuid,
  full_name: z.string(),
  preferred_name: z.string().nullable(),
  created_at: timestamp,
  updated_at: timestamp,
});
export type Guardian = z.infer<typeof guardianSchema>;

export const phoneE164 = z.string().regex(/^\+[1-9][0-9]{7,14}$/, "Número en formato +51…");

export const guardianContactSchema = z.object({
  guardian_id: uuid,
  phone_e164: phoneE164.nullable(),
  email: z.email().nullable(),
  whatsapp_opt_in_at: nullableTimestamp,
  updated_at: timestamp,
});
export type GuardianContact = z.infer<typeof guardianContactSchema>;

export const guardianStudentSchema = z.object({
  guardian_id: uuid,
  student_id: uuid,
  relationship: z.string(),
  household: z.number().int(),
  verified_by_staff_id: uuid.nullable(),
  verified_at: nullableTimestamp,
  revoked_at: nullableTimestamp,
  created_at: timestamp,
});
export type GuardianStudent = z.infer<typeof guardianStudentSchema>;

export const consentDocumentSchema = z.object({
  kind: consentKindSchema,
  version: z.string().regex(/^\d+\.\d+$/),
  title: z.string(),
  body: z.string(),
  effective_from: isoDate.nullable(),
  created_at: timestamp,
});
export type ConsentDocument = z.infer<typeof consentDocumentSchema>;

export const consentSchema = z.object({
  id: uuid,
  guardian_id: uuid,
  student_id: uuid,
  kind: consentKindSchema,
  version: z.string(),
  granted_at: timestamp,
  revoked_at: nullableTimestamp,
  created_at: timestamp,
});
export type Consent = z.infer<typeof consentSchema>;

// ── Calendar ─────────────────────────────────────────────────────────────────────────
export const weekSchema = z.object({
  id: uuid,
  school_year: z.number().int(),
  number: z.number().int().min(1).max(53),
  starts_on: isoDate,
  ends_on: isoDate,
  capture_closes_at: timestamp,
  send_at: timestamp,
  is_holiday: z.boolean(),
  holiday_label: z.string().nullable(),
});
export type Week = z.infer<typeof weekSchema>;

export const weekMarkerSchema = z.object({
  id: uuid,
  week_id: uuid,
  kind: z.enum(WEEK_MARKER_KINDS),
  student_id: uuid.nullable(),
  section_id: uuid.nullable(),
  note: z.string().nullable(),
  created_by: uuid.nullable(),
  created_at: timestamp,
});
export type WeekMarker = z.infer<typeof weekMarkerSchema>;

export const approvalDelegationSchema = z.object({
  id: uuid,
  section_id: uuid,
  week_id: uuid,
  delegate_staff_id: uuid,
  granted_by: uuid,
  granted_at: timestamp,
  revoked_at: nullableTimestamp,
});
export type ApprovalDelegation = z.infer<typeof approvalDelegationSchema>;

// ── Curriculum ───────────────────────────────────────────────────────────────────────
export const syllabusUnitSchema = z.object({
  id: uuid,
  section_id: uuid,
  area: z.string(),
  bimester: z.number().int().min(1).max(4),
  unit: z.number().int(),
  title: z.string(),
  outcomes: z.array(z.object({ code: z.string(), text: z.string() })),
  starts_on: isoDate.nullable(),
  ends_on: isoDate.nullable(),
});
export type SyllabusUnit = z.infer<typeof syllabusUnitSchema>;

export const mapaGoalSchema = z.object({
  id: uuid,
  student_id: uuid,
  question: pdpQuestionSchema,
  text: z.string(),
  progress: z.enum(MAPA_PROGRESS),
  bimester: z.number().int().nullable(),
  shared_with_family: z.boolean(),
  created_at: timestamp,
  updated_at: timestamp,
});
export type MapaGoal = z.infer<typeof mapaGoalSchema>;

export const rutaPracticeSchema = z.object({
  id: uuid,
  school_year: z.number().int(),
  month: z.number().int().min(1).max(12),
  title: z.string(),
  practice: z.string(),
});
export type RutaPractice = z.infer<typeof rutaPracticeSchema>;

// ── Capture and window ───────────────────────────────────────────────────────────────
export const captureSchema = z.object({
  id: uuid,
  student_id: uuid,
  staff_id: uuid,
  week_id: uuid,
  client_capture_id: z.string(),
  audio_path: z.string().nullable(),
  audio_seconds: z.number().nullable(),
  photo_path: z.string().nullable(),
  photo_only_this_student: z.boolean(),
  transcript: z.string().nullable(),
  transcribed_at: nullableTimestamp,
  observed_on: isoDate,
  created_at: timestamp,
});
export type Capture = z.infer<typeof captureSchema>;

export const windowSchema = z.object({
  id: uuid,
  student_id: uuid,
  week_id: uuid,
  stage_variant: stageVariantSchema,
  status: windowStatusSchema,
  drafted_by: z.enum(DRAFTED_BY).nullable(),
  capture_id: uuid.nullable(),
  moment: z.string().nullable(),
  context_line: z.string().nullable(),
  child_words: z.string().nullable(),
  child_agreed_to_share: z.boolean(),
  child_audio_path: z.string().nullable(),
  child_audio_seconds: z.number().nullable(),
  photo_path: z.string().nullable(),
  photo_alt: z.string().nullable(),
  drawing_path: z.string().nullable(),
  drawing_alt: z.string().nullable(),
  question: z.string().nullable(),
  question_guidance: z.string().nullable(),
  tutor_line: z.string().nullable(),
  ruta_practice_id: uuid.nullable(),
  pdp_question: pdpQuestionSchema.nullable(),
  author_staff_id: uuid.nullable(),
  observed_on: isoDate.nullable(),
  scheduled_for: nullableTimestamp,
  delivered_at: nullableTimestamp,
  opened_at: nullableTimestamp,
  withdrawn_reason: z.string().nullable(),
  created_at: timestamp,
  updated_at: timestamp,
});
export type WindowRow = z.infer<typeof windowSchema>;

export const windowBehindSchema = z.object({
  id: uuid,
  window_id: uuid,
  position: z.number().int().min(1).max(3),
  kind: behindKindSchema,
  label: z.string(),
  text: z.string(),
  source_ref: z.string().nullable(),
});
export type WindowBehind = z.infer<typeof windowBehindSchema>;

export const windowFlagSchema = z.object({
  id: uuid,
  window_id: uuid,
  check: z.enum(WINDOW_CHECKS),
  message: z.string(),
  suggestion: z.string().nullable(),
  created_at: timestamp,
  resolved_at: nullableTimestamp,
  resolved_by: uuid.nullable(),
});
export type WindowFlag = z.infer<typeof windowFlagSchema>;

export const draftRunSchema = z.object({
  id: uuid,
  window_id: uuid,
  capture_id: uuid.nullable(),
  prompt_version: z.string(),
  model: z.string(),
  input_tokens: z.number().int().nullable(),
  output_tokens: z.number().int().nullable(),
  cost_usd_micros: z.number().int().nullable(),
  latency_ms: z.number().int().nullable(),
  transcribe_ms: z.number().int().nullable(),
  outcome: z.enum(["listo", "marcado", "dificil", "error"]),
  error: z.string().nullable(),
  created_at: timestamp,
});
export type DraftRun = z.infer<typeof draftRunSchema>;

export const approvalSchema = z.object({
  id: uuid,
  window_id: uuid,
  content_hash: z.string().regex(/^[0-9a-f]{64}$/),
  approved_by: uuid,
  approved_as: z.enum(["tutor", "delegate"]),
  bulk: z.boolean(),
  approved_at: timestamp,
});
export type Approval = z.infer<typeof approvalSchema>;

export const deliverySchema = z.object({
  id: uuid,
  window_id: uuid,
  guardian_id: uuid,
  approval_id: uuid,
  channel: channelSchema,
  attempt: z.number().int(),
  status: z.enum(DELIVERY_STATUSES),
  provider_id: z.string().nullable(),
  error: z.string().nullable(),
  attempted_at: timestamp,
  updated_at: timestamp,
});
export type Delivery = z.infer<typeof deliverySchema>;

export const replySchema = z.object({
  id: uuid,
  window_id: uuid,
  guardian_id: uuid,
  audio_path: z.string().nullable(),
  audio_seconds: z.number().nullable(),
  transcript: z.string().nullable(),
  text: z.string().nullable(),
  mapa_agreement: z.boolean(),
  created_at: timestamp,
  acknowledged_by: uuid.nullable(),
  acknowledged_at: nullableTimestamp,
});
export type Reply = z.infer<typeof replySchema>;

export const psychologyReferralSchema = z.object({
  id: uuid,
  window_id: uuid,
  student_id: uuid,
  referred_by: uuid,
  reason: z.string(),
  created_at: timestamp,
  acknowledged_by: uuid.nullable(),
  acknowledged_at: nullableTimestamp,
});
export type PsychologyReferral = z.infer<typeof psychologyReferralSchema>;

export const studentSubmissionSchema = z.object({
  id: uuid,
  student_id: uuid,
  week_id: uuid,
  // Null when the student declined to share this week (migration 0700).
  moment: z.string().nullable(),
  question: z.string().nullable(),
  share_with_family: z.boolean(),
  status: z.enum(SUBMISSION_STATUSES),
  created_at: timestamp,
  updated_at: timestamp,
  // Student authorship (migration 0700, E9-01).
  observed_on: isoDate.nullable().optional(),
  window_id: uuid.nullable().optional(),
  declined_at: nullableTimestamp.optional(),
  tutor_may_send_line: z.boolean().optional(),
  sent_at: nullableTimestamp.optional(),
});
export type StudentSubmission = z.infer<typeof studentSubmissionSchema>;

// ── Auth and operations ──────────────────────────────────────────────────────────────
export const sessionRowSchema = z.object({
  id: uuid,
  subject_kind: z.enum(SUBJECT_KINDS),
  subject_id: uuid,
  created_via: z.enum(["code", "link", "demo"]),
  created_at: timestamp,
  expires_at: timestamp,
  revoked_at: nullableTimestamp,
});
export type SessionRow = z.infer<typeof sessionRowSchema>;

export const outboxSchema = z.object({
  id: uuid,
  channel: channelSchema,
  to_address: z.string(),
  template: z.string(),
  payload: z.record(z.string(), z.unknown()),
  idempotency_key: z.string().nullable(),
  adapter: z.string(),
  created_at: timestamp,
});
export type OutboxRow = z.infer<typeof outboxSchema>;

export const jobRunSchema = z.object({
  id: uuid,
  job: z.string(),
  idempotency_key: z.string(),
  status: z.enum(JOB_STATUSES),
  started_at: timestamp,
  finished_at: nullableTimestamp,
  detail: z.record(z.string(), z.unknown()),
  error: z.string().nullable(),
});
export type JobRun = z.infer<typeof jobRunSchema>;

export const auditLogSchema = z.object({
  id: z.number().int(),
  at: timestamp,
  actor_kind: z.enum(["guardian", "staff", "student", "system", "anonymous"]),
  actor_id: uuid.nullable(),
  actor_role: z.string().nullable(),
  action: z.string(),
  entity: z.string().nullable(),
  entity_id: uuid.nullable(),
  detail: z.record(z.string(), z.unknown()),
});
export type AuditLogRow = z.infer<typeof auditLogSchema>;

// ── Inputs: window content (what the pipeline, the tutor and the student write) ──────
export const behindRowInput = z.object({
  kind: behindKindSchema,
  label: text(LIMITS.behindLabel, 2),
  text: text(LIMITS.behindText, 2),
  source_ref: z.string().max(120).nullable().optional(),
});
export type BehindRowInput = z.infer<typeof behindRowInput>;

export const windowContentInput = z
  .object({
    stage_variant: stageVariantSchema,
    moment: text(LIMITS.moment),
    context_line: text(LIMITS.contextLine).nullable().optional(),
    child_words: text(LIMITS.childWords).nullable().optional(),
    child_agreed_to_share: z.boolean().default(false),
    question: text(LIMITS.question),
    question_guidance: text(LIMITS.questionGuidance).nullable().optional(),
    tutor_line: text(LIMITS.tutorLine).nullable().optional(),
    photo_alt: text(LIMITS.photoAlt).nullable().optional(),
    pdp_question: pdpQuestionSchema.nullable().optional(),
    behind: z.array(behindRowInput).max(LIMITS.behindRows),
  })
  .superRefine((v, ctx) => {
    if (v.child_words && v.stage_variant !== "early_years" && !v.child_agreed_to_share) {
      ctx.addIssue({
        code: "custom",
        path: ["child_agreed_to_share"],
        message: "Sus palabras solo se comparten con su acuerdo.",
      });
    }
  });
export type WindowContentInput = z.infer<typeof windowContentInput>;

/** Structured output the Drafter port must return (spec §5.3). */
export const draftOutputSchema = z.object({
  moment: text(LIMITS.moment),
  behind: z.array(behindRowInput).max(LIMITS.behindRows),
  question: text(LIMITS.question),
  pdp_question: pdpQuestionSchema.nullable(),
  flags: z.array(
    z.object({
      check: z.enum(WINDOW_CHECKS),
      message: text(160, 3),
      suggestion: text(220).nullable(),
    }),
  ),
});
export type DraftOutput = z.infer<typeof draftOutputSchema>;

export const replyInput = z
  .object({
    window_id: uuid,
    text: text(LIMITS.replyText).nullable().optional(),
    audio_path: z.string().max(300).nullable().optional(),
    mapa_agreement: z.boolean().default(false),
  })
  .refine((v) => Boolean(v.text) || Boolean(v.audio_path), {
    message: "Escriba unas palabras o grabe su voz.",
  });
export type ReplyInput = z.infer<typeof replyInput>;
