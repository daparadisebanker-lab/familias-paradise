import type { Stage } from "@/lib/domain/enums";

import { DRAFT_EARLY_YEARS } from "./draft-early-years";
import { DRAFT_GLOBAL_PRIMARY } from "./draft-global-primary";
import { DRAFT_GLOBAL_SECONDARY } from "./draft-global-secondary";
import { REVIEW } from "./review";
import { SCREEN } from "./screen";

/**
 * Versioned prompts for the Claude drafter (E3-02, E3-05). The run record stores
 * "<id>-<version>" for every call (draft_runs.prompt_version). Bump `version` on any change
 * to a prompt or to the shared rules it includes, and run `pnpm eval` before it ships.
 */
export interface PromptFile {
  readonly id: string;
  readonly version: string;
  readonly system: string;
}

export const DRAFT_PROMPTS: Record<Stage, PromptFile> = {
  early_years: DRAFT_EARLY_YEARS,
  global_primary: DRAFT_GLOBAL_PRIMARY,
  global_secondary: DRAFT_GLOBAL_SECONDARY,
};

export const SCREEN_PROMPT: PromptFile = SCREEN;
export const REVIEW_PROMPT: PromptFile = REVIEW;

export const promptTag = (p: PromptFile): string => `${p.id}-${p.version}`;
