import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { BEHIND_KINDS, PDP_QUESTIONS, WINDOW_CHECKS } from "@/lib/domain/enums";
import { draftOutputSchema, type DraftOutput } from "@/lib/domain/schemas";
import type {
  DraftInput,
  DraftResult,
  DraftUsage,
  Drafter,
  ReviewInput,
  ReviewResult,
  ScreenInput,
  ScreenResult,
} from "@/lib/ports/drafter";

import {
  DRAFT_PROMPTS,
  REVIEW_PROMPT,
  SCREEN_PROMPT,
  promptTag,
  type PromptFile,
} from "../../../../prompts";
import { SENSITIVE_CATEGORIES } from "../lexicons";

/**
 * Claude drafter (E3-02, E3-05): three calls, each with structured output and a versioned
 * prompt from /prompts.
 *
 *   screen  — tema sensible, on the transcript, before any draft (fails closed upstream);
 *   draft   — moment, detrás rows, question, flags (stage prompt);
 *   review  — the second layer of the checks (nicknames, added facts, closed questions).
 *
 * Selected with DRAFTER=claude and ANTHROPIC_API_KEY (off by default). Every output is
 * validated with zod; the pipeline validates it again and verifies every cited id against
 * the database. The transcript is passed as data inside tags whose closing tags are
 * neutralised, and every prompt instructs the model to treat it as data.
 *
 * NOT VERIFIED against the live API (no key in development): covered by contract tests
 * with a mocked client (tests/drafting/claude-adapter.test.ts).
 */

/** The slice of the SDK this adapter uses, so tests can pass a mock. */
export interface ClaudeClient {
  beta: {
    messages: {
      create(
        params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming,
        options?: { timeout?: number; maxRetries?: number; signal?: AbortSignal },
      ): PromiseLike<Anthropic.Beta.Messages.BetaMessage>;
    };
  };
}

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface ClaudeDrafterOptions {
  apiKey?: string;
  client?: ClaudeClient;
  model?: string;
  /** Effort for the draft call; screen and review use `checkEffort`. */
  effort?: Effort;
  checkEffort?: Effort;
  /** Per call, milliseconds. The pipeline budget is well under 2 minutes per capture. */
  timeoutMs?: number;
  maxRetries?: number;
}

/** USD per million tokens. Check the provider's pricing page when a model changes. */
const PRICES: Record<
  string,
  { input: number; output: number; cacheWrite: number; cacheRead: number }
> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  "claude-sonnet-5-5": { input: 3, output: 15, cacheWrite: 3.75, cacheRead: 0.3 },
  "claude-haiku-5-5": { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 },
};
const FALLBACK_PRICE = PRICES["claude-opus-5-5"]!;

export function costUsdMicros(model: string, u: Anthropic.Beta.Messages.BetaUsage): number {
  const p = PRICES[model] ?? FALLBACK_PRICE;
  // Price per MTok == micro-dollars per token.
  return Math.round(
    u.input_tokens * p.input +
      u.output_tokens * p.output +
      (u.cache_creation_input_tokens ?? 0) * p.cacheWrite +
      (u.cache_read_input_tokens ?? 0) * p.cacheRead,
  );
}

export class ClaudeOutputError extends Error {}

// ── JSON schemas for structured output (no length limits: zod enforces those) ──────────
const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] };
const flagJson = {
  type: "object",
  additionalProperties: false,
  required: ["check", "message", "suggestion"],
  properties: {
    check: { type: "string", enum: [...WINDOW_CHECKS] },
    message: { type: "string" },
    suggestion: nullableString,
  },
};
const DRAFT_JSON = {
  type: "object",
  additionalProperties: false,
  required: ["moment", "behind", "question", "pdp_question", "flags"],
  properties: {
    moment: { type: "string" },
    behind: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "label", "text", "source_ref"],
        properties: {
          kind: { type: "string", enum: [...BEHIND_KINDS] },
          label: { type: "string" },
          text: { type: "string" },
          source_ref: nullableString,
        },
      },
    },
    question: { type: "string" },
    pdp_question: { anyOf: [{ type: "string", enum: [...PDP_QUESTIONS] }, { type: "null" }] },
    flags: { type: "array", items: flagJson },
  },
};
const SCREEN_JSON = {
  type: "object",
  additionalProperties: false,
  required: ["sensitive", "categories"],
  properties: {
    sensitive: { type: "boolean" },
    categories: { type: "array", items: { type: "string", enum: [...SENSITIVE_CATEGORIES] } },
  },
};
const REVIEW_JSON = {
  type: "object",
  additionalProperties: false,
  required: ["flags"],
  properties: { flags: { type: "array", items: flagJson } },
};

const screenSchema = z.object({
  sensitive: z.boolean(),
  categories: z.array(z.enum(SENSITIVE_CATEGORIES)),
});
const reviewSchema = z.object({ flags: draftOutputSchema.shape.flags });

/** Put people's text inside a tag without letting it close the tag. */
export function asData(tag: string, text: string): string {
  const safe = text.replace(
    /<\s*\/?\s*(transcripcion|texto_estudiante|borrador|contexto)\b[^>]*>/gi,
    "[etiqueta]",
  );
  return `<${tag}>\n${safe}\n</${tag}>`;
}

function draftUserMessage(input: DraftInput): string {
  const ctx = {
    estudiante: {
      nombre: input.student.firstName,
      etapa: input.student.stage,
      grado: input.student.gradeLabel,
    },
    fecha_observada: input.observedOn ?? null,
    otros_estudiantes_de_la_seccion: input.rosterFirstNames,
    unidades: input.syllabusUnits.map((u) => ({
      source_ref: `syllabus:${u.id}`,
      area: u.area,
      titulo: u.title,
      logros: u.outcomes,
    })),
    metas_mapa_personal: input.mapaGoals.map((g) => ({
      source_ref: `mapa:${g.id}`,
      pregunta: g.question,
      texto: g.text,
    })),
    valor_source_ref: input.captureId ? `capture:${input.captureId}` : null,
    ruta_de_familias: input.rutaPractice
      ? { titulo: input.rutaPractice.title, practica: input.rutaPractice.practice }
      : null,
  };
  const parts = [
    asData("contexto", JSON.stringify(ctx, null, 1)),
    asData("transcripcion", input.transcript),
  ];
  if (input.studentText) {
    parts.push(
      asData(
        "texto_estudiante",
        [input.studentText.moment, input.studentText.question ?? ""].join("\n"),
      ),
    );
  }
  parts.push("Devuelva el borrador como el objeto JSON pedido.");
  return parts.join("\n\n");
}

function textOf(message: Anthropic.Beta.Messages.BetaMessage): string {
  return message.content
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

function usageOf(model: string, u: Anthropic.Beta.Messages.BetaUsage): DraftUsage {
  return {
    inputTokens:
      u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    outputTokens: u.output_tokens,
    costUsdMicros: costUsdMicros(model, u),
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
  };
}

function addUsage(a: DraftUsage, b: DraftUsage): DraftUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    costUsdMicros: a.costUsdMicros + b.costUsdMicros,
    cacheReadTokens: (a.cacheReadTokens ?? 0) + (b.cacheReadTokens ?? 0),
    cacheWriteTokens: (a.cacheWriteTokens ?? 0) + (b.cacheWriteTokens ?? 0),
  };
}

export function createClaudeDrafter(options: ClaudeDrafterOptions = {}): Drafter {
  const model = options.model ?? "claude-opus-5-5";
  const effort = options.effort ?? "medium";
  const checkEffort = options.checkEffort ?? "low";
  const timeout = options.timeoutMs ?? 30_000;
  const maxRetries = options.maxRetries ?? 1;
  let client = options.client ?? null;
  const getClient = (): ClaudeClient => {
    if (!client) {
      if (!options.apiKey) throw new Error("drafter_not_configured: ANTHROPIC_API_KEY is missing");
      client = new Anthropic({ apiKey: options.apiKey });
    }
    return client;
  };

  async function call(
    prompt: PromptFile,
    messages: Anthropic.Beta.Messages.BetaMessageParam[],
    schema: Record<string, unknown>,
    callEffort: Effort,
    maxTokens: number,
  ): Promise<{ json: unknown; usage: DraftUsage; model: string }> {
    const message = await getClient().beta.messages.create(
      {
        model,
        max_tokens: maxTokens,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        // The system prompt is identical across calls of the same kind: cache it.
        system: [{ type: "text", text: prompt.system, cache_control: { type: "ephemeral" } }],
        messages,
        output_config: { effort: callEffort, format: { type: "json_schema", schema } },
      },
      { timeout, maxRetries },
    );
    const servedModel = typeof message.model === "string" ? message.model : model;
    const usage = usageOf(servedModel, message.usage);
    if (message.stop_reason === "refusal")
      throw new ClaudeOutputError("claude_refusal: the model declined");
    if (message.stop_reason === "max_tokens")
      throw new ClaudeOutputError("claude_max_tokens: output cut off");
    let json: unknown;
    try {
      json = JSON.parse(textOf(message));
    } catch {
      throw new ClaudeOutputError("claude_invalid_json: output is not JSON");
    }
    return { json, usage, model: servedModel };
  }

  return {
    name: "claude",

    async screen(input: ScreenInput): Promise<ScreenResult> {
      const started = Date.now();
      const r = await call(
        SCREEN_PROMPT,
        [
          {
            role: "user",
            content: `${asData("transcripcion", input.transcript)}\n\nResponda con el objeto JSON pedido.`,
          },
        ],
        SCREEN_JSON,
        checkEffort,
        2_000,
      );
      const parsed = screenSchema.safeParse(r.json);
      // Unparseable screen: treat as sensitive (closed), never as clear.
      const out = parsed.success ? parsed.data : { sensitive: true, categories: [] };
      return {
        sensitive: out.sensitive,
        categories: out.categories,
        promptVersion: promptTag(SCREEN_PROMPT),
        model: r.model,
        usage: r.usage,
        latencyMs: Date.now() - started,
      };
    },

    async draft(input: DraftInput): Promise<DraftResult> {
      const started = Date.now();
      const prompt = DRAFT_PROMPTS[input.student.stage];
      const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
        { role: "user", content: draftUserMessage(input) },
      ];
      let r = await call(prompt, messages, DRAFT_JSON, effort, 8_000);
      let usage = r.usage;
      let parsed = draftOutputSchema.safeParse(r.json);
      if (!parsed.success) {
        // One repair attempt: say which limits were broken (no content in the message).
        const issues = parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .slice(0, 8)
          .join("; ");
        messages.push(
          { role: "assistant", content: JSON.stringify(r.json) },
          {
            role: "user",
            content: `La respuesta no cumple el formato o los límites (${issues}). Devuélvala corregida, sin añadir hechos.`,
          },
        );
        r = await call(prompt, messages, DRAFT_JSON, effort, 8_000);
        usage = addUsage(usage, r.usage);
        parsed = draftOutputSchema.safeParse(r.json);
        if (!parsed.success)
          throw new ClaudeOutputError("draft_invalid_output: limits not met after repair");
      }
      const output: DraftOutput = parsed.data;
      return {
        output,
        promptVersion: promptTag(prompt),
        model: r.model,
        usage,
        latencyMs: Date.now() - started,
      };
    },

    async review(input: ReviewInput): Promise<ReviewResult> {
      const started = Date.now();
      const ctx = {
        estudiante: input.student.firstName,
        etapa: input.student.stage,
        otros_estudiantes_de_la_seccion: input.rosterFirstNames,
      };
      const r = await call(
        REVIEW_PROMPT,
        [
          {
            role: "user",
            content: [
              asData("contexto", JSON.stringify(ctx)),
              asData("transcripcion", input.transcript),
              asData("borrador", JSON.stringify(input.draft, null, 1)),
              "Responda con el objeto JSON pedido.",
            ].join("\n\n"),
          },
        ],
        REVIEW_JSON,
        checkEffort,
        3_000,
      );
      const parsed = reviewSchema.safeParse(r.json);
      if (!parsed.success)
        throw new ClaudeOutputError("claude_invalid_review: output does not match the schema");
      return {
        flags: parsed.data.flags,
        promptVersion: promptTag(REVIEW_PROMPT),
        model: r.model,
        usage: r.usage,
        latencyMs: Date.now() - started,
      };
    },
  };
}
