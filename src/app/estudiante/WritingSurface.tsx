"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";

import { Button, cn, Eyebrow } from "@/components/ui";

import { autosaveAction, sendAction, type FormState } from "./actions";

export interface WritingDay {
  value: string;
  label: string;
}

/**
 * E9-01 writing surface. The student's words are set in the serif (their voice); the
 * interface stays in the sans. Autosave runs only while the text is a draft; once it is
 * with the tutor, changes go out with "Enviar los cambios".
 */
export function WritingSurface({
  initial,
  days,
  limits,
  autosave,
  sent,
  tutorName,
}: {
  initial: { moment: string; question: string; observedOn: string };
  days: WritingDay[];
  limits: { moment: number; question: number };
  autosave: boolean;
  sent: boolean;
  /** "Prof. Diego R.", or null when the section has no tutor yet. */
  tutorName: string | null;
}) {
  const [moment, setMoment] = useState(initial.moment);
  const [question, setQuestion] = useState(initial.question);
  const [observedOn, setObservedOn] = useState(initial.observedOn);
  const [saved, setSaved] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [state, dispatch, pending] = useActionState<FormState, FormData>(sendAction, {});
  const first = useRef(true);

  useEffect(() => {
    if (!autosave) return;
    if (first.current) {
      first.current = false;
      return;
    }
    if ([...moment].length > limits.moment || [...question].length > limits.question) return;
    const t = setTimeout(async () => {
      const result = await autosaveAction({ moment, question, observedOn });
      if ("error" in result) {
        setSaveError(result.error);
      } else {
        setSaveError(null);
        setSaved(result.savedAt);
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [autosave, moment, question, observedOn, limits.moment, limits.question]);

  // Count characters as the database does (code points), not UTF-16 units.
  const momentLength = [...moment].length;
  const questionLength = [...question].length;
  const left = limits.moment - momentLength;
  const over = left < 0;
  const questionOver = questionLength > limits.question;

  return (
    <form action={dispatch} className="flex flex-col gap-8 px-6 pt-8" noValidate>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="moment">
            <Eyebrow as="span">Su momento</Eyebrow>
          </label>
          <p id="moment-help" className="m-0 text-muted">
            Algo que hizo, aprendió o le costó esta semana, en sus palabras.
          </p>
        </div>
        <textarea
          id="moment"
          name="moment"
          value={moment}
          onChange={(e) => setMoment(e.target.value)}
          rows={5}
          aria-describedby="moment-help moment-count"
          aria-invalid={over || undefined}
          className={cn(
            "min-h-[200px] w-full resize-y rounded-sm border bg-paper p-4 font-voice text-24 leading-[1.3] font-semibold text-night placeholder:font-normal placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2",
            over ? "border-danger" : "border-night",
          )}
          placeholder="Esta semana…"
        />
        <div className="flex items-baseline justify-between gap-4">
          <p
            id="moment-count"
            className={cn(
              "m-0 font-mono text-12 [font-variant-numeric:tabular-nums]",
              over ? "text-danger" : "text-muted",
            )}
          >
            {over
              ? `${-left} ${-left === 1 ? "carácter" : "caracteres"} de más`
              : `${momentLength} de ${limits.moment}`}
          </p>
          {autosave ? (
            <p className="m-0 font-mono text-12 text-muted">
              {saveError ? (
                <span className="text-danger">{saveError}</span>
              ) : saved ? (
                `Guardado · ${saved}`
              ) : (
                "Se guarda solo"
              )}
            </p>
          ) : null}
        </div>
        {/* Screen readers hear a failed save, not every successful one. */}
        <p className="sr-only" aria-live="assertive">
          {saveError ?? ""}
        </p>
        {/* Screen readers hear the limit only when it matters, not on every key. */}
        <p className="sr-only" aria-live="polite">
          {over
            ? `Pasó el límite de ${limits.moment} caracteres.`
            : left <= 20
              ? `Quedan ${left} caracteres.`
              : ""}
        </p>
      </div>

      {days.length > 0 ? (
        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="mb-3 p-0">
            <Eyebrow as="span">¿Qué día pasó?</Eyebrow>
          </legend>
          <div className="flex flex-wrap gap-2">
            {days.map((d) => (
              <label key={d.value} className="relative">
                <input
                  type="radio"
                  name="observedOn"
                  value={d.value}
                  checked={observedOn === d.value}
                  onChange={() => setObservedOn(d.value)}
                  className="peer sr-only"
                />
                <span className="inline-flex min-h-[44px] cursor-pointer items-center rounded-sm border border-night px-4 text-14 font-medium transition-colors peer-checked:bg-night peer-checked:text-on-night peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 hover:bg-paper peer-checked:hover:bg-night">
                  {d.label}
                </span>
              </label>
            ))}
          </div>
          <p className="m-0 text-14 text-muted">Opcional. Ayuda a ubicarlo en la semana.</p>
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="question">
            <Eyebrow as="span">Una pregunta para su familia</Eyebrow>
          </label>
          <p id="question-help" className="m-0 text-muted">
            Opcional. Para conversar en casa el fin de semana.
          </p>
        </div>
        <input
          id="question"
          name="question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          aria-describedby="question-help question-count"
          aria-invalid={questionOver || undefined}
          className={cn(
            "min-h-[56px] w-full rounded-sm border bg-paper px-4 font-voice text-20 font-semibold text-night focus-visible:outline-2 focus-visible:outline-offset-2",
            questionOver ? "border-danger" : "border-night",
          )}
        />
        <p
          id="question-count"
          className={cn(
            "m-0 font-mono text-12 [font-variant-numeric:tabular-nums]",
            questionOver ? "text-danger" : "text-muted",
          )}
        >
          {questionLength} de {limits.question}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {state.error ? (
          <p role="alert" className="m-0 text-14 text-danger">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending || over || questionOver}>
          {pending ? "Enviando…" : sent ? "Enviar los cambios" : "Enviar a tutoría"}
        </Button>
        <p className="m-0 text-14 text-muted">
          {tutorName ?? "Su tutoría"} lo lee, puede añadir una línea y lo aprueba. Solo entonces
          llega a su familia, el viernes a las 4:00 p. m.
        </p>
        {sent ? (
          <Link
            href="/estudiante"
            className="flex min-h-[48px] items-center text-[15px] font-medium underline underline-offset-4"
          >
            Dejarlo como está
          </Link>
        ) : (
          <Link
            href="/estudiante/no-compartir"
            className="flex min-h-[48px] items-center text-[15px] font-medium underline underline-offset-4"
          >
            Esta semana prefiero no compartir
          </Link>
        )}
      </div>
    </form>
  );
}
