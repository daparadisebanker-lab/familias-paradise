import type { DraftOutput } from "@/lib/domain/schemas";
import type { PdpQuestion, Stage } from "@/lib/domain/enums";

/**
 * Drafter port: transcript → structured draft (spec §5.3). The real adapter (an LLM with
 * structured output and a versioned prompt in /prompts) belongs to the drafting-pipeline
 * owner; see docs/ARCHITECTURE.md. Contract:
 *   - may rephrase the teacher's words, may not add facts;
 *   - returns flags, never decides approval;
 *   - is never called for a hard week (the pipeline routes those to `dificil` first).
 */
export interface DraftInput {
  transcript: string;
  student: { firstName: string; stage: Stage; gradeLabel: string };
  /** First names of the other students in the section (for the other-student check). */
  rosterFirstNames: string[];
  syllabusUnits: {
    id: string;
    area: string;
    title: string;
    outcomes: { code: string; text: string }[];
  }[];
  mapaGoals: { id: string; question: PdpQuestion; text: string }[];
  rutaPractice: { id: string; title: string; practice: string } | null;
  /** Date the teacher observed the moment (yyyy-mm-dd, Lima), to anchor "hoy". */
  observedOn?: string | null;
  /** Global Secondary: the student's own text. Drafters must return it unchanged. */
  studentText?: { moment: string; question: string | null } | null;
  /** The capture the draft comes from (source_ref of a "valor" row). */
  captureId?: string | null;
}

export interface DraftUsage {
  inputTokens: number;
  outputTokens: number;
  costUsdMicros: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

export interface DraftResult {
  output: DraftOutput;
  promptVersion: string;
  model: string;
  usage: DraftUsage;
  latencyMs: number;
}

/** Model screen for sensitive topics (runs on the transcript before any draft). */
export interface ScreenInput {
  transcript: string;
  student: { firstName: string; stage: Stage };
}
export interface ScreenResult {
  sensitive: boolean;
  categories: string[];
  promptVersion: string;
  model: string;
  usage: DraftUsage;
  latencyMs: number;
}

/** Model review of a finished draft (second layer of the checks, spec §5.4). */
export interface ReviewInput {
  transcript: string;
  student: { firstName: string; stage: Stage };
  rosterFirstNames: string[];
  draft: {
    moment: string | null;
    question: string | null;
    child_words?: string | null;
    tutor_line?: string | null;
    behind: { kind: string; text: string }[];
  };
}
export interface ReviewResult {
  flags: DraftOutput["flags"];
  promptVersion: string;
  model: string;
  usage: DraftUsage;
  latencyMs: number;
}

export interface Drafter {
  readonly name: string;
  draft(input: DraftInput): Promise<DraftResult>;
  /** Optional model screen; the deterministic screen always runs first. */
  screen?(input: ScreenInput): Promise<ScreenResult>;
  /** Optional model review; the deterministic checks always run first. */
  review?(input: ReviewInput): Promise<ReviewResult>;
}

/**
 * Fixture drafter: deterministic and offline, good enough to make the demo convincing and
 * the evaluation set stable. It lives with the drafting pipeline (src/lib/drafting).
 */
export { createFixtureDrafter } from "@/lib/drafting/adapters/fixture";
