"use client";

import { useActionState } from "react";

import { Button, Eyebrow } from "@/components/ui";

import type { DoorKey } from "@/lib/auth/door";

import { confirmCode, requestCode, resendCode, type SignInState } from "./actions";

const input =
  "min-h-[56px] w-full rounded-block border border-night bg-paper px-4 text-20 text-night placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 aria-[invalid=true]:border-danger";

const OFFLINE = "No hay conexión en este momento. Revise su señal e intente otra vez.";

/**
 * E1-04: sign in with a one-time code by WhatsApp or e-mail. Two steps, one primary action
 * each. Server actions answer the same for unknown addresses (no account enumeration).
 */
export function SignInForm({ door }: { door: DoorKey }) {
  const staff = door === "colegio";
  const [state, dispatch, pending] = useActionState<SignInState, FormData>(
    async (prev, form) => {
      const intent = String(form.get("intent") ?? "");
      if (intent === "back")
        return { step: "identify", value: prev.step === "code" ? prev.value : "" };
      if (typeof navigator !== "undefined" && !navigator.onLine) return withError(prev, OFFLINE);
      try {
        if (intent === "resend") return await resendCode(prev);
        return prev.step === "code" ? await confirmCode(prev, form) : await requestCode(prev, form);
      } catch (error) {
        // A redirect after signing in is thrown as a special error: let it through.
        if (isRedirect(error)) throw error;
        return withError(prev, OFFLINE);
      }
    },
    { step: "identify" },
  );

  if (state.step === "pending") return <Pending />;

  if (state.step === "code") {
    const where = state.channel === "whatsapp" ? "su WhatsApp" : "su correo";
    return (
      <div className="flex flex-col gap-8">
        <Heading
          eyebrow="Paso 2 de 2"
          title={state.channel === "whatsapp" ? "Revise su WhatsApp." : "Revise su correo."}
        >
          Le enviamos un código de seis dígitos a{" "}
          <span className="font-mono text-14 tracking-[0.06em] whitespace-nowrap">
            {state.hint}
          </span>
          . Vence en diez minutos.
        </Heading>
        <form action={dispatch} className="flex flex-col gap-4" noValidate>
          {state.spent ? null : (
            <>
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
                autoFocus
                aria-invalid={Boolean(state.error)}
                aria-describedby={state.error ? "code-error" : "code-help"}
                className={`${input} font-mono tracking-[0.3em]`}
              />
            </>
          )}
          <Message id="code-error" error={state.error} notice={state.notice}>
            <span id="code-help">Si no llega en un minuto, revise {where} o pida otro.</span>
          </Message>
          {state.spent ? (
            <Button type="submit" name="intent" value="resend" disabled={pending}>
              {pending ? "Enviando" : "Enviarme un código nuevo"}
            </Button>
          ) : (
            <Button type="submit" name="intent" value="confirm" disabled={pending}>
              {pending ? "Comprobando" : "Entrar"}
            </Button>
          )}
          <div className="flex flex-wrap gap-x-6">
            {state.spent ? null : (
              <Button type="submit" variant="text" name="intent" value="resend" disabled={pending}>
                Enviar otro código
              </Button>
            )}
            <Button type="submit" variant="text" name="intent" value="back" disabled={pending}>
              Usar otro número o correo
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <Heading
        eyebrow={staff ? "Equipo del colegio" : "Familias Paradise"}
        title="Entrar sin contraseña."
        as="h1"
      >
        {staff
          ? "Escriba su correo del colegio. Le enviaremos un código de seis dígitos."
          : "Escriba el celular o el correo que la escuela tiene registrado. Le enviaremos un código de seis dígitos."}
      </Heading>
      <form action={dispatch} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="puerta" value={door} />
        <label htmlFor="identifier" className="text-14 font-medium">
          {staff ? "Correo del colegio" : "Celular o correo"}
        </label>
        <input
          id="identifier"
          name="identifier"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={state.value}
          required
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "identifier-error" : "identifier-help"}
          className={input}
        />
        <Message id="identifier-error" error={state.error}>
          <span id="identifier-help">
            {staff
              ? "El que la oficina registró para usted."
              : "Por ejemplo: 987 654 321 o nombre@correo.com"}
          </span>
        </Message>
        <Button type="submit" name="intent" value="request" disabled={pending}>
          {pending ? "Enviando" : "Enviarme un código"}
        </Button>
      </form>
    </div>
  );
}

function withError(prev: SignInState, error: string): SignInState {
  if (prev.step === "pending") return prev;
  return { ...prev, error, ...(prev.step === "code" ? { notice: undefined } : {}) };
}

function isRedirect(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}

function Heading({
  eyebrow,
  title,
  children,
  as = "h2",
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
  as?: "h1" | "h2";
}) {
  const Title = as;
  return (
    <div className="flex flex-col gap-4">
      <Eyebrow>{eyebrow}</Eyebrow>
      <Title className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-60">
        {title}
      </Title>
      <p className="m-0 text-muted">{children}</p>
    </div>
  );
}

function Message({
  id,
  error,
  notice,
  children,
}: {
  id: string;
  error?: string;
  notice?: string;
  children: React.ReactNode;
}) {
  if (error) {
    return (
      <p id={id} role="alert" className="m-0 text-14 text-danger">
        {error}
      </p>
    );
  }
  return (
    <p role="status" aria-live="polite" className="m-0 text-14 text-muted">
      {notice ?? children}
    </p>
  );
}

function Pending() {
  return (
    <div className="flex flex-col gap-8">
      <Heading eyebrow="Falta un paso" title="La oficina aún no confirma su vínculo." as="h1">
        Antes de ver el primer Momento, la oficina de la escuela confirma que usted es apoderado del
        estudiante. Cuando lo confirme, podrá entrar con este mismo celular o correo.
      </Heading>
      <p className="m-0 border-t border-line pt-4 text-14 text-muted">
        Si cree que ya debería poder entrar, avise a la oficina de la escuela.
      </p>
    </div>
  );
}
