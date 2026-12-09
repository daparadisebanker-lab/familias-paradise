import { draftOutputSchema, type DraftOutput } from "@/lib/domain/schemas";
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
}

export interface DraftResult {
  output: DraftOutput;
  promptVersion: string;
  model: string;
  usage: { inputTokens: number; outputTokens: number; costUsdMicros: number };
  latencyMs: number;
}

export interface Drafter {
  readonly name: string;
  draft(input: DraftInput): Promise<DraftResult>;
}

const EMPTY_ADJECTIVES =
  /\b(muy bien|excelente|genial|bien hecho|buen trabajo|participó activamente)\b/i;
const SENSITIVE =
  /\b(salud|enferm|médic|medic|discipl|castig|pelea|conflicto|divorci|separaci|duelo|falleci|seguridad|acoso|llor)/i;

/**
 * Fixture drafter: deterministic rules good enough to exercise every path of the review
 * screen (listo, marcado for another student or an empty adjective, sensitive topic).
 * It is not the quality bar; the evaluation set (E3-07) is.
 */
export function createFixtureDrafter(): Drafter {
  return {
    name: "fixture",
    async draft(input) {
      const started = Date.now();
      const sentence = input.transcript.split(/(?<=[.!?])\s+/)[0]?.trim() ?? input.transcript;
      const moment = [...sentence].slice(0, 220).join("");
      const flags: DraftOutput["flags"] = [];

      const others = input.rosterFirstNames.filter(
        (n) =>
          n !== input.student.firstName &&
          new RegExp(`\\b${escape(n)}\\b`, "i").test(input.transcript),
      );
      if (others.length > 0) {
        flags.push({
          check: "otro_estudiante",
          message: "Nombra a otro estudiante.",
          suggestion: others.reduce(
            (t, n) => t.replace(new RegExp(`\\b${escape(n)}\\b`, "gi"), "un compañero"),
            moment,
          ),
        });
      }
      if (EMPTY_ADJECTIVES.test(input.transcript)) {
        const match = EMPTY_ADJECTIVES.exec(input.transcript)?.[0] ?? "";
        flags.push({
          check: "hecho_concreto",
          message: `Adjetivo sin hecho: «${match}».`,
          suggestion: "¿Qué hizo exactamente, qué día y con qué?",
        });
      }
      if (SENSITIVE.test(input.transcript)) {
        flags.push({
          check: "tema_sensible",
          message: "Tema sensible: lo escribe su tutor.",
          suggestion: null,
        });
      }

      const unit = input.syllabusUnits[0];
      const goal = input.mapaGoals[0];
      const behind: DraftOutput["behind"] = [];
      if (unit)
        behind.push({
          kind: "aprendizaje",
          label: "Lo que aprendió",
          text: clip(`${unit.area}: ${unit.title}.`, 120),
          source_ref: `syllabus:${unit.id}`,
        });
      if (goal)
        behind.push({
          kind: "mapa",
          label: `Su Mapa Personal · ${goal.question}`,
          text: clip(`Su meta es «${goal.text}».`, 120),
          source_ref: `mapa:${goal.id}`,
        });

      const output = draftOutputSchema.parse({
        moment,
        behind,
        question: "¿Qué fue lo que más te costó y cómo lo resolviste?",
        pdp_question: goal?.question ?? null,
        flags,
      });
      return {
        output,
        promptVersion: "fixture-1",
        model: "fixture",
        usage: { inputTokens: 0, outputTokens: 0, costUsdMicros: 0 },
        latencyMs: Date.now() - started,
      };
    },
  };
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clip(s: string, max: number): string {
  return [...s].length <= max ? s : [...s].slice(0, max - 1).join("") + "…";
}
