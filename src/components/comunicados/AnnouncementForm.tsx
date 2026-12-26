"use client";

import { useActionState, useState } from "react";

import { Button, Eyebrow, cn } from "@/components/ui";
import { STAGE_LABEL, STAGES } from "@/lib/domain/enums";
import {
  GRADES,
  gradeLabel,
  type StaffAnnouncement,
  audienceValue,
} from "@/lib/announcements/model";

import { saveAnnouncementAction, type AnnouncementFormState } from "./actions";
import { AnnouncementCard } from "./AnnouncementCard";

const field =
  "min-h-[48px] w-full rounded-block border border-edge bg-paper surface-well px-3 text-16 text-night focus-visible:outline-2 focus-visible:outline-offset-2";
const labelText = "text-14 font-medium";

/** Writes an announcement beside its preview: the same card the family will read. */
export function AnnouncementForm({
  initial,
  today,
  until,
}: {
  initial?: StaffAnnouncement;
  today: string;
  /** The default last day. */
  until: string;
}) {
  const [state, dispatch, pending] = useActionState<AnnouncementFormState, FormData>(
    saveAnnouncementAction,
    {},
  );
  const [draft, setDraft] = useState({
    kind: initial?.kind ?? ("comunicado" as const),
    title: initial?.title ?? "",
    body: initial?.body ?? "",
    to: initial ? audienceValue(initial) : "todos",
    from: initial?.from ?? today,
    until: initial?.until ?? until,
    link:
      initial?.actionHref === "/calendario" ? "calendario" : initial?.actionHref ? "mensaje" : "",
  });
  const set = (key: keyof typeof draft) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));
  const stage = STAGES.find((s) => draft.to.split(":")[1] === s) ?? null;
  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
      {/* onSubmit would lose the no-JS path; the fields are controlled only for the preview. */}
      <form action={dispatch} className="flex min-w-0 flex-col gap-6" data-announcement-form>
        {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className={cn(labelText, "pb-2")}>Tipo</legend>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                ["comunicado", "Comunicado"],
                ["invitacion", "Invitación"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex min-h-[48px] cursor-pointer items-center justify-center rounded-pill border border-line px-2 text-14 font-medium transition-state has-[:checked]:border-night has-[:checked]:bg-night has-[:checked]:text-on-night has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
              >
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={draft.kind === value}
                  onChange={set("kind")}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-2">
          <span className={labelText}>Título</span>
          <input
            name="title"
            required
            minLength={3}
            maxLength={80}
            value={draft.title}
            onChange={set("title")}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className={labelText}>Texto</span>
          <textarea
            name="body"
            required
            minLength={10}
            maxLength={600}
            rows={5}
            value={draft.body}
            onChange={set("body")}
            aria-describedby="texto-largo"
            className={cn(field, "py-3")}
          />
          <span id="texto-largo" className="text-14 text-muted">
            {draft.body.length} de 600 letras
          </span>
        </label>
        <label className="flex flex-col gap-2">
          <span className={labelText}>A quién llega</span>
          <select name="to" value={draft.to} onChange={set("to")} className={field}>
            <option value="todos">Todas las familias</option>
            {STAGES.map((s) => (
              <optgroup key={s} label={STAGE_LABEL[s]}>
                <option value={`etapa:${s}`}>Todo {STAGE_LABEL[s]}</option>
                {GRADES[s].map((g) => (
                  <option key={g} value={`grado:${s}:${g}`}>
                    {gradeLabel(s, g)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-1 gap-6 tablet:grid-cols-2 tablet:gap-3">
          <label className="flex min-w-0 flex-col gap-2">
            <span className={labelText}>Se muestra desde</span>
            <input
              type="date"
              name="from"
              required
              value={draft.from}
              onChange={set("from")}
              className={field}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-2">
            <span className={labelText}>Hasta</span>
            <input
              type="date"
              name="until"
              required
              min={draft.from}
              value={draft.until}
              onChange={set("until")}
              className={field}
            />
          </label>
        </div>
        <label className="flex flex-col gap-2">
          <span className={labelText}>Botón</span>
          <select name="link" value={draft.link} onChange={set("link")} className={field}>
            <option value="">Sin botón: solo «Entendido»</option>
            <option value="calendario">Ver el calendario</option>
            <option value="mensaje">Escribir al colegio</option>
          </select>
        </label>
        {state.error ? (
          <p role="alert" className="m-0 text-14 text-danger">
            {state.error}
          </p>
        ) : null}
        <div className="flex flex-col gap-2">
          <Button type="submit" name="intent" value="enviar" disabled={pending}>
            {pending ? "Enviando…" : "Enviar a aprobación"}
          </Button>
          <Button type="submit" variant="text" name="intent" value="guardar" disabled={pending}>
            Guardar como borrador
          </Button>
        </div>
      </form>
      <section
        aria-label="Vista previa"
        className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:self-start"
      >
        <Eyebrow>Así lo verá la familia</Eyebrow>
        <AnnouncementCard a={{ ...draft, stage }} />
      </section>
    </div>
  );
}
