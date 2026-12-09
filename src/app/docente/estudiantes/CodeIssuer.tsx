"use client";

import { useActionState } from "react";

import { Button, Record } from "@/components/ui";

import { issueCodeAction, markSeenAction, type IssueState, type SeenState } from "./actions";

/** One row per student: "Dar código" shows the code large, once, for the student to type. */
export function CodeIssuer({ studentId, name }: { studentId: string; name: string }) {
  const [state, dispatch, pending] = useActionState<IssueState, FormData>(issueCodeAction, {
    status: "idle",
  });
  return (
    <form action={dispatch} className="flex flex-col gap-3">
      <input type="hidden" name="studentId" value={studentId} />
      {state.status === "issued" ? (
        <div role="status" className="flex flex-col gap-1">
          <span className="sr-only">Código para {name}: </span>
          <span className="font-mono text-38 leading-none font-medium tracking-[0.12em]">
            {state.code}
          </span>
          <Record>Vence a las {state.until} · sirve una vez</Record>
        </div>
      ) : null}
      {state.status === "error" ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        <span>
          {pending ? "Creando…" : state.status === "issued" ? "Dar otro código" : "Dar código"}
          <span className="sr-only"> a {name}</span>
        </span>
      </Button>
    </form>
  );
}

export function MarkSeen({ requestId, name }: { requestId: string; name: string }) {
  const [state, dispatch, pending] = useActionState<SeenState, FormData>(markSeenAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-2">
      <input type="hidden" name="requestId" value={requestId} />
      {state.error ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        <span>
          {pending ? "Guardando…" : "Ya conversamos"}
          <span className="sr-only"> con {name}</span>
        </span>
      </Button>
    </form>
  );
}
