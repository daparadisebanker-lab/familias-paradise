"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui";

import { declineAction, type FormState } from "../actions";

const OPTIONS = [
  {
    value: "si",
    title: "Que mi tutoría envíe solo su línea",
    body: "Su familia recibe unas palabras de su tutoría sobre la semana, sin nada escrito por usted.",
  },
  {
    value: "no",
    title: "Que no se envíe nada esta semana",
    body: "Su familia no recibe una ventana suya esta semana.",
  },
];

/** E9-01: declining to share. The choice about the tutor's line is the student's. */
export function DeclineForm() {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(declineAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-6">
      <fieldset
        className="m-0 flex flex-col gap-3 border-0 p-0"
        aria-describedby={state.error ? "decline-error" : undefined}
      >
        <legend className="mb-3 p-0 font-medium">¿Qué prefiere?</legend>
        {OPTIONS.map((o) => (
          <label
            key={o.value}
            className="flex cursor-pointer gap-4 border-t border-line py-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
          >
            <input
              type="radio"
              name="tutorLine"
              value={o.value}
              required
              className="size-5 mt-1 shrink-0 accent-night"
            />
            <span className="flex flex-col gap-1">
              <span className="font-medium">{o.title}</span>
              <span className="text-14 text-muted">{o.body}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {state.error ? (
        <p id="decline-error" role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Guardando…" : "Confirmar"}
      </Button>
    </form>
  );
}
