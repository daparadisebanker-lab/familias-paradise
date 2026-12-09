"use client";

import { useActionState } from "react";

import { Button, Eyebrow } from "@/components/ui";

import { confirmCode, requestCode, type SignInState } from "./actions";

const input =
  "min-h-[56px] w-full rounded-sm border border-night bg-paper px-4 text-20 text-night placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2";

/** E1-04: one-time code by WhatsApp or e-mail. Two steps, one action each. */
export function SignInForm() {
  const [state, dispatch, pending] = useActionState<SignInState, FormData>(
    (prev, form) => (prev.step === "code" ? confirmCode(prev, form) : requestCode(prev, form)),
    { step: "identify" },
  );

  if (state.step === "code") {
    return (
      <form action={dispatch} className="flex flex-col gap-4" noValidate>
        <Eyebrow as="h2">Paso 2 de 2</Eyebrow>
        <p className="m-0">
          Le enviamos un código de seis dígitos a {state.hint}. Vence en diez minutos.
        </p>
        <label htmlFor="code" className="text-14 font-medium">
          Código
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "code-error" : undefined}
          className={`${input} font-mono tracking-[0.3em]`}
        />
        {state.error ? (
          <p id="code-error" role="alert" className="m-0 text-14 text-danger">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          Entrar
        </Button>
      </form>
    );
  }

  return (
    <form action={dispatch} className="flex flex-col gap-4" noValidate>
      <label htmlFor="identifier" className="text-14 font-medium">
        Su celular o su correo
      </label>
      <input
        id="identifier"
        name="identifier"
        autoComplete="username"
        defaultValue={state.value}
        required
        aria-invalid={Boolean(state.error)}
        aria-describedby={state.error ? "identifier-error" : "identifier-help"}
        className={input}
      />
      {state.error ? (
        <p id="identifier-error" role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : (
        <p id="identifier-help" className="m-0 text-14 text-muted">
          El que la escuela tiene registrado. Le enviaremos un código.
        </p>
      )}
      <Button type="submit" disabled={pending}>
        Enviarme un código
      </Button>
    </form>
  );
}
