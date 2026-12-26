"use client";

import { useActionState } from "react";

import { Button, Record, cn } from "@/components/ui";

import { addNoticeAction, type NoticeState } from "./actions";

const field =
  "min-h-[44px] w-full rounded-block border border-edge bg-paper surface-well px-3 text-16 text-night focus-visible:outline-2 focus-visible:outline-offset-2";
const labelText = "text-14 font-medium";

const KINDS = [
  { value: "aviso", label: "Aviso" },
  { value: "actividad", label: "Actividad" },
  { value: "evaluacion", label: "Evaluación" },
  { value: "conferencia", label: "Conferencia" },
] as const;

/**
 * A date or a notice for the section: kind, title, day (and, if needed, the last day and
 * the time), a short text. Four fields to fill in the usual case.
 */
export function NoticeForm({ sectionId, today }: { sectionId: string; today: string }) {
  const [state, dispatch, pending] = useActionState<NoticeState, FormData>(addNoticeAction, {
    status: "idle",
  });
  return (
    <form action={dispatch} className="flex flex-col gap-6" data-notice-form>
      <input type="hidden" name="sectionId" value={sectionId} />
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className={cn(labelText, "pb-2")}>Tipo</legend>
        <div className="grid grid-cols-2 gap-1 tablet:grid-cols-4">
          {KINDS.map((k, i) => (
            <label
              key={k.value}
              className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-pill border border-line px-2 text-14 font-medium transition-state has-[:checked]:border-night has-[:checked]:bg-night has-[:checked]:text-on-night has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
            >
              <input
                type="radio"
                name="kind"
                value={k.value}
                defaultChecked={i === 0}
                className="sr-only"
              />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="title" className="flex flex-col gap-2">
        <span className={labelText}>Título</span>
        <input
          id="title"
          name="title"
          required
          minLength={3}
          maxLength={120}
          className={field}
          placeholder="Traer materiales para la feria de ciencias"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label htmlFor="startsOn" className="flex flex-col gap-2">
          <span className={labelText}>Día</span>
          <input
            id="startsOn"
            name="startsOn"
            type="date"
            required
            min={today}
            defaultValue={today}
            className={field}
          />
        </label>
        <label htmlFor="time" className="flex flex-col gap-2">
          <span className={labelText}>Hora (opcional)</span>
          <input id="time" name="time" type="time" className={field} />
        </label>
      </div>
      <label htmlFor="endsOn" className="flex flex-col gap-2">
        <span className={labelText}>Hasta (opcional, si dura varios días)</span>
        <input id="endsOn" name="endsOn" type="date" min={today} className={field} />
      </label>
      <label htmlFor="body" className="flex flex-col gap-2">
        <span className={labelText}>Detalle (opcional)</span>
        <textarea id="body" name="body" maxLength={600} rows={3} className={cn(field, "py-3")} />
      </label>
      <div className="flex flex-col gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Publicando…" : "Publicar para la sección"}
        </Button>
        <div role="status" aria-live="polite" className="min-h-[20px]">
          {state.status === "saved" ? <Record tone="inherit">{state.message}</Record> : null}
          {state.status === "error" ? (
            <p role="alert" className="m-0 text-14 text-danger">
              {state.error}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  );
}
