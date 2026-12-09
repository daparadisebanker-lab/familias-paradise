import { draftOutputSchema, LIMITS, type DraftOutput } from "@/lib/domain/schemas";
import type { Drafter, DraftInput } from "@/lib/ports/drafter";

import { bankFor } from "../question-bank";
import { bestGoal, bestUnit, momentFromTranscript, selfNameForms } from "../linking";
import { nameVariants } from "../roster";
import { TEMPLATES, behindText, questionFromMoment, valueFor } from "../templates";
import { capitalize, length } from "../text";

export const FIXTURE_PROMPT_VERSION = "fixture-2";

/**
 * Fixture drafter (E3-02, deterministic). It does what the prompt asks the model to do,
 * with rules instead of a model:
 *   - the moment is the teacher's clearest sentence, fillers and meta talk removed, the
 *     child's name dropped from the start, "hoy" anchored to the weekday; nothing added;
 *   - a question the teacher dictated ("¿…?") is kept; otherwise one is built from the
 *     moment's verb and object; otherwise the question bank;
 *   - "detrás" rows link to the best-matching syllabus unit, a shared Mapa Personal goal
 *     and a value, only when the words support it;
 *   - Global Secondary: the student's text is returned unchanged.
 * It raises no flags itself: the pipeline's checks do that for every drafter alike.
 */
export function createFixtureDrafter(): Drafter {
  return {
    name: "fixture",
    async draft(input: DraftInput) {
      const started = Date.now();
      const template = TEMPLATES[input.student.stage];
      const self = selfNameForms(input.student.firstName, nameVariants(input.student.firstName));

      const moment = input.studentText
        ? input.studentText.moment
        : (momentFromTranscript(input.transcript, {
            selfVariants: self,
            observedOn: input.observedOn ?? null,
          }) ?? input.transcript.trim().slice(0, LIMITS.moment));

      const linkText = `${input.studentText?.moment ?? ""} ${input.transcript}`;
      const unitHit = bestUnit(
        linkText,
        input.syllabusUnits.map((u) => ({ ...u, bimester: 0 })),
      );
      const goal = bestGoal(linkText, input.mapaGoals);

      let question: string | null = input.studentText ? input.studentText.question : null;
      if (!input.studentText) {
        const dictated = /¿[^?]{4,78}\?/.exec(input.transcript)?.[0];
        question =
          (dictated && length(dictated) <= LIMITS.question ? dictated : null) ??
          questionFromMoment(moment, input.student.stage) ??
          bankFor(input.student.stage, unitHit?.unit.area)[0]?.text ??
          null;
      }

      const behind: DraftOutput["behind"] = [];
      if (unitHit) {
        const text =
          input.student.stage === "early_years"
            ? capitalize(unitHit.outcome)
            : `${unitHit.unit.area}: ${unitHit.outcome.charAt(0).toLowerCase()}${unitHit.outcome.slice(1)}`;
        behind.push({
          kind: "aprendizaje",
          label: template.labels.aprendizaje,
          text: behindText(text),
          source_ref: `syllabus:${unitHit.unit.id}`,
        });
      }
      if (goal) {
        behind.push({
          kind: "mapa",
          label: template.labels.mapa(goal.question),
          text: behindText(`Su meta: «${goal.text}»`),
          source_ref: `mapa:${goal.id}`,
        });
      }
      const value = valueFor(moment);
      if (value && behind.length < LIMITS.behindRows && input.captureId) {
        behind.push({
          kind: "valor",
          label: template.labels.valor(value.value),
          text: behindText(value.description),
          source_ref: `capture:${input.captureId}`,
        });
      }

      const output = draftOutputSchema.parse({
        moment: moment || "—",
        behind,
        question: question ?? "—",
        pdp_question: goal?.question ?? null,
        flags: [],
      });
      return {
        output,
        promptVersion: FIXTURE_PROMPT_VERSION,
        model: "fixture",
        usage: { inputTokens: 0, outputTokens: 0, costUsdMicros: 0 },
        latencyMs: Date.now() - started,
      };
    },
  };
}
