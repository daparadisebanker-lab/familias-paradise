"use client";

import { useId, useState, useTransition } from "react";

import { Button, Eyebrow, Record } from "@/components/ui";
import { PDP_LABEL } from "@/lib/domain/enums";
import { LIMITS } from "@/lib/domain/schemas";
import type { TutorTitle } from "@/lib/family/addressing";
import { REFERRAL_RULE_IS_PLACEHOLDER } from "@/lib/review/referral";
import type { ReviewRow } from "@/lib/review/types";

import { saveHardAction, type ActionResult } from "../actions";

import { FamilyPreview } from "./FamilyPreview";
import { CountedField } from "./parts";

const behindText = (row: ReviewRow, kind: string) =>
  row.behind.find((b) => b.kind === kind)?.text ?? "";
const clip = (s: string, n: number) =>
  [...s].length > n ? [...s].slice(0, n - 1).join("") + "…" : s;

/**
 * Hard-week editor (E4-04, spec §9, V06). The tutor writes every field: no automatic
 * draft, no photo, no child's words. The family preview below follows the text as it is
 * typed. Saving informs Psicología under the provisional protocol rule (D-06 open).
 */
export function HardWeekForm({
  row,
  weekLabel,
  tutorTitle = null,
  onResult,
}: {
  row: ReviewRow;
  weekLabel: string;
  /** How the family addresses the tutor, for the preview's wording. */
  tutorTitle?: TutorTitle;
  onResult: (r: ActionResult) => void;
}) {
  const ids = useId();
  const [pending, start] = useTransition();
  const savedGoal = row.behind.find((b) => b.kind === "mapa");
  const savedGoalId = savedGoal
    ? (row.goals.find((g) => savedGoal.text === clip(g.text, LIMITS.behindText))?.id ?? "")
    : "";
  const [f, setF] = useState({
    moment: row.moment ?? "",
    contextLine: row.contextLine ?? "",
    aula: behindText(row, "aula"),
    propuesta: behindText(row, "propuesta"),
    goalId: savedGoalId,
    question: row.question ?? "",
    guidance: row.guidance ?? "",
  });
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const goal = row.goals.find((g) => g.id === f.goalId) ?? null;
  const goalRow = goal
    ? {
        label: `Su meta · ${PDP_LABEL[goal.question]}`,
        text: clip(goal.text, LIMITS.behindText),
        goalId: goal.id,
      }
    : null;

  const len = (s: string) => [...s].length;
  const tooLong =
    len(f.moment) > LIMITS.moment ||
    len(f.contextLine) > LIMITS.contextLine ||
    len(f.aula) > LIMITS.behindText ||
    len(f.propuesta) > LIMITS.behindText ||
    len(f.question) > LIMITS.question ||
    len(f.guidance) > LIMITS.questionGuidance;
  const missing =
    !f.moment.trim() || len(f.aula.trim()) < 2 || len(f.propuesta.trim()) < 2 || !f.question.trim();
  const saved =
    f.moment === (row.moment ?? "") &&
    f.contextLine === (row.contextLine ?? "") &&
    f.aula === behindText(row, "aula") &&
    f.propuesta === behindText(row, "propuesta") &&
    f.goalId === savedGoalId &&
    f.question === (row.question ?? "") &&
    f.guidance === (row.guidance ?? "");

  const behind = [
    { position: 1, kind: "aula" as const, label: "En el aula", text: f.aula },
    { position: 2, kind: "propuesta" as const, label: "Mi propuesta", text: f.propuesta },
    ...(goalRow
      ? [{ position: 3, kind: "mapa" as const, label: goalRow.label, text: goalRow.text }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <form
        aria-label={`Semana difícil de ${row.firstName}`}
        className="flex flex-col gap-4 bg-paper p-6"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            onResult(
              await saveHardAction({
                windowId: row.windowId,
                seenHash: row.hash,
                moment: f.moment,
                contextLine: f.contextLine.trim() ? f.contextLine : null,
                aula: f.aula,
                propuesta: f.propuesta,
                goal: goalRow,
                question: f.question,
                guidance: f.guidance.trim() ? f.guidance : null,
              }),
            );
          });
        }}
      >
        <CountedField
          id={`${ids}-m`}
          label="Lo que pasó"
          value={f.moment}
          max={LIMITS.moment}
          rows={3}
          required
          onChange={set("moment")}
        />
        <CountedField
          id={`${ids}-c`}
          label="Una línea de contexto (opcional)"
          value={f.contextLine}
          max={LIMITS.contextLine}
          rows={2}
          onChange={set("contextLine")}
        />
        <CountedField
          id={`${ids}-a`}
          label="Lo que hicimos en el aula"
          value={f.aula}
          max={LIMITS.behindText}
          rows={2}
          required
          onChange={set("aula")}
        />
        <CountedField
          id={`${ids}-p`}
          label="Lo que usted propone"
          value={f.propuesta}
          max={LIMITS.behindText}
          rows={2}
          required
          onChange={set("propuesta")}
        />
        <div className="flex flex-col gap-2">
          <label
            htmlFor={`${ids}-g`}
            className="font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase"
          >
            Su meta en el Mapa Personal
          </label>
          {row.goals.length > 0 ? (
            <select
              id={`${ids}-g`}
              value={f.goalId}
              onChange={(e) => set("goalId")(e.target.value)}
              className="min-h-[48px] w-full rounded-block border border-line bg-ground px-4 text-16 text-night"
            >
              <option value="">Sin vincular a una meta</option>
              {row.goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {PDP_LABEL[g.question]}: {clip(g.text, 70)}
                </option>
              ))}
            </select>
          ) : (
            <p id={`${ids}-g`} className="m-0 text-14 text-muted">
              {row.firstName} aún no tiene metas en el Mapa Personal.
            </p>
          )}
        </div>
        <CountedField
          id={`${ids}-q`}
          label="Pregunta para la cena"
          value={f.question}
          max={LIMITS.question}
          rows={2}
          required
          onChange={set("question")}
        />
        <CountedField
          id={`${ids}-i`}
          label="Una indicación para la familia (opcional)"
          value={f.guidance}
          max={LIMITS.questionGuidance}
          rows={2}
          onChange={set("guidance")}
        />
        <div className="flex flex-col gap-1 bg-ground p-4 text-14">
          <p className="m-0">
            Al guardar, Psicología queda informada, según el protocolo de semana difícil. El Momento
            no se envía hasta que usted lo apruebe.
          </p>
          {REFERRAL_RULE_IS_PLACEHOLDER ? (
            <Record>Regla provisional · decisión D-06 pendiente</Record>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            variant="secondary"
            className="bg-night text-on-night hover:bg-night-soft"
            disabled={pending || tooLong || missing || saved}
          >
            Guardar el Momento
          </Button>
          {!saved ? (
            <span className="text-14 text-muted" role="status">
              Hay cambios sin guardar. Guárdelos antes de aprobar.
            </span>
          ) : null}
        </div>
        {tooLong ? (
          <p className="m-0 text-14 text-gp-deep">Acorte el texto marcado para poder guardar.</p>
        ) : null}
      </form>
      <div className="flex flex-col gap-3">
        <Eyebrow as="h3">Así lo recibirá la familia</Eyebrow>
        <div
          tabIndex={0}
          role="region"
          aria-label={`Vista previa del Momento de ${row.firstName}`}
          className="overflow-hidden border-y border-line lg:max-h-[min(1100px,calc(100dvh-160px))] lg:overflow-y-auto"
        >
          <FamilyPreview
            row={row}
            weekLabel={weekLabel}
            tutorTitle={tutorTitle}
            draft={{
              moment: f.moment,
              contextLine: f.contextLine || null,
              question: f.question,
              guidance: f.guidance || null,
              behind,
            }}
          />
        </div>
      </div>
    </div>
  );
}
