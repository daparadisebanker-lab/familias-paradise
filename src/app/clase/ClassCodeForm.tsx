"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui";

import { enterWithClassCode, type ClassCodeState } from "./actions";

export function ClassCodeForm() {
  const [state, dispatch, pending] = useActionState<ClassCodeState, FormData>(
    enterWithClassCode,
    {},
  );
  return (
    <form action={dispatch} className="flex flex-col gap-4" noValidate>
      <label htmlFor="code" className="text-14 font-medium">
        Código de la clase
      </label>
      <input
        id="code"
        name="code"
        defaultValue={state.value}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={12}
        required
        aria-invalid={Boolean(state.error)}
        aria-describedby={state.error ? "code-error" : "code-help"}
        className="min-h-[56px] w-full rounded-block border border-night bg-paper px-4 font-mono text-24 tracking-[0.2em] text-night uppercase focus-visible:outline-2 focus-visible:outline-offset-2"
      />
      {state.error ? (
        <p id="code-error" role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : (
        <p id="code-help" className="m-0 text-14 text-muted">
          Ocho letras y números, como ACDE-3479. Sirve una sola vez y vence en 20 minutos.
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
