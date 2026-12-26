"use client";

import { useActionState } from "react";

import { Button, Record, cn } from "@/components/ui";

import { addEvidenceAction, setResultAction, type LearningFormState } from "./actions";

const field =
  "min-h-[44px] w-full rounded-block border border-edge bg-paper surface-well px-3 text-16 text-night focus-visible:outline-2 focus-visible:outline-offset-2";
const labelText = "text-14 font-medium";

export interface ScaleOption {
  value: string;
  name: string;
}

interface Common {
  studentId: string;
  subjectId: string;
  bimester: number;
  scale: ScaleOption[];
  scaleLabel: string;
}

function Feedback({ state }: { state: LearningFormState }) {
  return (
    <div role="status" aria-live="polite" className="min-h-[20px]">
      {state.status === "saved" ? <Record tone="inherit">{state.message}</Record> : null}
      {state.status === "error" ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

function ScaleChoice({
  scale,
  scaleLabel,
  optional,
  defaultValue,
}: {
  scale: ScaleOption[];
  scaleLabel: string;
  optional: boolean;
  defaultValue?: string | null;
}) {
  const options = optional ? [{ value: "", name: "Sin valor" }, ...scale] : scale;
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className={cn(labelText, "pb-2")}>Escala{optional ? " (opcional)" : ""}</legend>
      <div
        className={cn(
          "grid gap-1",
          options.length > 4 ? "grid-cols-2 tablet:grid-cols-5" : "grid-cols-2 tablet:grid-cols-4",
        )}
      >
        {options.map((o) => (
          <label
            key={o.value || "none"}
            className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-pill border border-line px-2 text-center text-14 leading-[1.1] font-medium transition-state has-[:checked]:border-night has-[:checked]:bg-night has-[:checked]:text-on-night has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
          >
            <input
              type="radio"
              name="scaleValue"
              value={o.value}
              required={!optional}
              defaultChecked={(defaultValue ?? "") === o.value && (optional || !!o.value)}
              className="sr-only"
            />
            {o.value ? <span className="type-record">{o.value}</span> : null}
            <span className={o.value ? "text-12" : undefined}>{o.name}</span>
          </label>
        ))}
      </div>
      <Record>{scaleLabel}</Record>
    </fieldset>
  );
}

function BimesterSelect({ id, value }: { id: string; value: number }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-2">
      <span className={labelText}>Bimestre</span>
      <select id={id} name="bimester" defaultValue={value} className={field}>
        {[1, 2, 3, 4].map((b) => (
          <option key={b} value={b}>
            {["I", "II", "III", "IV"][b - 1]} bimestre
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * «Registrar evidencia»: what the student did, in one sentence someone could have seen
 * (DESIGN_GUIDE §6), with the day, the bimester and, if it applies, the statement it shows.
 */
export function EvidenceForm({
  studentId,
  subjectId,
  bimester,
  scale,
  scaleLabel,
  today,
  statements,
}: Common & { today: string; statements: { id: string; text: string }[] }) {
  const [state, dispatch, pending] = useActionState<LearningFormState, FormData>(
    addEvidenceAction,
    { status: "idle" },
  );
  return (
    <form action={dispatch} className="flex flex-col gap-6" data-evidence-form>
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <label htmlFor="what" className="flex flex-col gap-2">
        <span className={labelText}>Qué hizo</span>
        <textarea
          id="what"
          name="what"
          required
          minLength={3}
          maxLength={280}
          rows={3}
          placeholder="Explicó a su grupo cómo resolvió el problema de las fracciones."
          className={cn(field, "py-3")}
        />
      </label>
      {statements.length > 0 ? (
        <label htmlFor="statementId" className="flex flex-col gap-2">
          <span className={labelText}>Muestra que ya puede… (opcional)</span>
          <select id="statementId" name="statementId" defaultValue="" className={field}>
            <option value="">—</option>
            {statements.map((s) => (
              <option key={s.id} value={s.id}>
                {s.text.length > 90 ? `${s.text.slice(0, 88)}…` : s.text}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <label htmlFor="observedOn" className="flex flex-col gap-2">
          <span className={labelText}>Día</span>
          <input
            id="observedOn"
            name="observedOn"
            type="date"
            required
            defaultValue={today}
            max={today}
            className={field}
          />
        </label>
        <BimesterSelect id="evidence-bimester" value={bimester} />
      </div>
      <ScaleChoice scale={scale} scaleLabel={scaleLabel} optional />
      <div className="flex flex-col gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Registrar evidencia"}
        </Button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** «Resultado del bimestre»: a value of the scale and, if useful, a short note. */
export function ResultForm({
  studentId,
  subjectId,
  bimester,
  scale,
  scaleLabel,
  current,
}: Common & { current: string | null }) {
  const [state, dispatch, pending] = useActionState<LearningFormState, FormData>(setResultAction, {
    status: "idle",
  });
  return (
    <form action={dispatch} className="flex flex-col gap-6" data-result-form>
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <BimesterSelect id="result-bimester" value={bimester} />
      <ScaleChoice scale={scale} scaleLabel={scaleLabel} optional={false} defaultValue={current} />
      <label htmlFor="note" className="flex flex-col gap-2">
        <span className={labelText}>Nota para la familia (opcional)</span>
        <textarea id="note" name="note" maxLength={280} rows={2} className={cn(field, "py-3")} />
      </label>
      <div className="flex flex-col gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Guardando…" : "Guardar resultado"}
        </Button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
