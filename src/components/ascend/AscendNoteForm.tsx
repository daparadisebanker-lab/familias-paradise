"use client";

import { useActionState, useId, useRef } from "react";

import { Button, cn } from "@/components/ui";

/**
 * One form to add a record to a Paradise Ascend path: the kind, the step, a route when the
 * step compares routes, one sentence. The student notes decisions and open questions; the
 * tutor records conversations, explorations and evidence. The server action re-reads the
 * actor and the database decides (RLS and the guard trigger); the refusal comes back as an
 * alert. On success the form clears and the page shows the new record.
 */
export type AscendFormState = { error?: string; ok?: number };

const field =
  "min-h-[44px] w-full rounded-block border border-edge bg-paper surface-well px-3 text-16 text-night focus-visible:outline-2 focus-visible:outline-offset-2";

export interface AscendFormOption {
  value: string;
  label: string;
}

export function AscendNoteForm({
  action,
  kinds,
  steps,
  defaultStep,
  routes,
  hidden,
  noteLabel,
  noteHelp,
  submitLabel,
  showDate = false,
  maxDate,
}: {
  action: (prev: AscendFormState, form: FormData) => Promise<AscendFormState>;
  kinds: AscendFormOption[];
  steps: AscendFormOption[];
  defaultStep?: string;
  routes: AscendFormOption[];
  hidden?: Record<string, string>;
  noteLabel: string;
  noteHelp: string;
  submitLabel: string;
  /** Tutor form: the date it happened (default today). */
  showDate?: boolean;
  maxDate?: string;
}) {
  const [state, dispatch, pending] = useActionState<AscendFormState, FormData>(
    async (prev, form) => {
      const next = await action(prev, form);
      if (next.ok) formRef.current?.reset();
      return next;
    },
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();
  const label = "flex flex-col gap-1 text-14 font-medium";

  return (
    <form ref={formRef} action={dispatch} className="flex flex-col gap-4">
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-14 font-medium">Qué es</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {kinds.map((k, i) => (
            <label key={k.value} className="flex min-h-[44px] items-center gap-2 text-[15px]">
              <input
                type="radio"
                name="kind"
                value={k.value}
                defaultChecked={i === 0}
                className="size-4 accent-night"
              />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
        <label className={label}>
          Paso
          <select name="step" defaultValue={defaultStep} className={field}>
            {steps.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Ruta (solo en los pasos que comparan rutas)
          <select name="route" defaultValue="" className={field}>
            <option value="">Ninguna en particular</option>
            {routes.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {showDate ? (
        <label className={cn(label, "tablet:max-w-[50%] tablet:pr-2")}>
          Fecha
          <input
            type="date"
            name="occurredOn"
            max={maxDate}
            defaultValue={maxDate}
            className={field}
          />
        </label>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-note`} className="text-14 font-medium">
          {noteLabel}
        </label>
        <p id={`${id}-help`} className="m-0 text-14 text-muted">
          {noteHelp}
        </p>
        <textarea
          id={`${id}-note`}
          name="note"
          rows={3}
          maxLength={200}
          required
          aria-describedby={`${id}-help`}
          className="min-h-[96px] w-full resize-y rounded-block border border-edge bg-paper p-3 text-16 leading-[1.45] text-night surface-well focus-visible:outline-2 focus-visible:outline-offset-2"
        />
      </div>
      {state.error ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
      {state.ok && !state.error ? (
        <p role="status" className="m-0 text-14">
          Guardado. Ya aparece en el camino.
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={pending} className="self-start">
        {pending ? "Guardando…" : submitLabel}
      </Button>
    </form>
  );
}
