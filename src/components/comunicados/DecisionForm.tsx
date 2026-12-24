"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui";

import { decideAnnouncementAction, type DecisionState } from "./actions";

/** Leadership's answer to one version: approve it, or return it with what must change. */
export function ApprovalForm({
  id,
  version,
  title,
}: {
  id: string;
  version: number;
  title: string;
}) {
  const [state, dispatch, pending] = useActionState<DecisionState, FormData>(
    decideAnnouncementAction,
    {},
  );
  return (
    <form action={dispatch} className="flex flex-col gap-4" data-approval={id}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <Button type="submit" name="intent" value="aprobar" disabled={pending} formNoValidate>
        {pending ? "Guardando…" : "Aprobar este texto"}
        <span className="sr-only">: {title}</span>
      </Button>
      <details className="border-t border-line">
        <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4">
          Devolver con una nota
        </summary>
        <div className="flex flex-col gap-3 pt-2 pb-4">
          <label className="flex flex-col gap-2">
            <span className="text-14 font-medium">Qué debe cambiar</span>
            <textarea
              name="note"
              rows={2}
              maxLength={300}
              className="w-full rounded-block border border-edge bg-paper px-3 py-3 text-16 surface-well"
            />
          </label>
          <Button
            type="submit"
            variant="secondary"
            name="intent"
            value="devolver"
            disabled={pending}
          >
            Devolver
          </Button>
        </div>
      </details>
      {state.error ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

/** Takes an approved announcement away from every family at once. */
export function WithdrawForm({
  id,
  version,
  title,
}: {
  id: string;
  version: number;
  title: string;
}) {
  const [state, dispatch, pending] = useActionState<DecisionState, FormData>(
    decideAnnouncementAction,
    {},
  );
  return (
    <form action={dispatch}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <Button type="submit" variant="text" name="intent" value="retirar" disabled={pending}>
        Retirar<span className="sr-only">: {title}</span>
      </Button>
      {state.error ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
