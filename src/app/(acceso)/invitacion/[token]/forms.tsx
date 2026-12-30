"use client";

import { useActionState } from "react";

import { field, labelText } from "@/components/mensajes/fields";
import { Button, cn } from "@/components/ui";
import { KeptTextarea } from "@/components/ui/KeptField";
import { ADMISSION_CONSENT } from "@/lib/admission/model";

import { answerAction, eraseAction, openAction, type FamilyState } from "./actions";

function Problem({ state }: { state: FamilyState }) {
  return (
    <p role="status" aria-live="polite" className="m-0 min-h-[21px] text-14 text-danger">
      {state?.error}
    </p>
  );
}

export function OpenForm({ token }: { token: string }) {
  const [state, dispatch, pending] = useActionState(openAction, null);
  return (
    <form action={dispatch} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending}>
        {pending ? "Abriendo" : "Abrir la invitación"}
      </Button>
      <Problem state={state} />
    </form>
  );
}

/** Confirms the visit; `after` is the same consent, asked again once the family came. */
export function AnswerForm({
  token,
  child,
  after = false,
}: {
  token: string;
  child: string;
  after?: boolean;
}) {
  const [state, dispatch, pending] = useActionState(answerAction, null);
  return (
    <form action={dispatch} className="flex flex-col gap-6" data-answer-form>
      <input type="hidden" name="token" value={token} />
      {after ? null : (
        <label className="flex flex-col gap-3">
          <span className="font-voice text-30 leading-[1.1] font-semibold">
            ¿Qué le entusiasma hoy a {child}?
          </span>
          <span className="text-muted">
            Una línea basta. Quien los reciba la leerá antes de conocerlos.
          </span>
          <KeptTextarea
            name="words"
            rows={3}
            maxLength={280}
            className={cn(field, "py-3 leading-[1.45]")}
          />
        </label>
      )}
      <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          name="consent"
          value="si"
          required={after}
          className="mt-1 size-6 shrink-0 accent-(--night)"
        />
        <span className={cn(labelText, "leading-[1.45]")}>
          {ADMISSION_CONSENT.text(child)}
          {after ? null : (
            <span className="block pt-1 font-normal text-muted">
              Es opcional: la visita es la misma si no lo marca.
            </span>
          )}
        </span>
      </label>
      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={pending}>
          {after ? "Autorizar el Momento" : "Confirmar la visita"}
        </Button>
        <Problem state={state} />
      </div>
    </form>
  );
}

export function EraseForm({ token }: { token: string }) {
  const [state, dispatch, pending] = useActionState(eraseAction, null);
  return (
    <details>
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-14 underline underline-offset-4">
        Borrar todo lo que guardamos
      </summary>
      <form action={dispatch} className="flex max-w-[52ch] flex-col items-start gap-3 pt-2">
        <input type="hidden" name="token" value={token} />
        <p className="m-0 text-14 text-muted">
          Se borran esta invitación, lo que ustedes escribieron y el Momento. No se puede deshacer.
          Su proceso de admisión no cambia.
        </p>
        <Button type="submit" variant="secondary" disabled={pending}>
          Borrar ahora
        </Button>
        <Problem state={state} />
      </form>
    </details>
  );
}
