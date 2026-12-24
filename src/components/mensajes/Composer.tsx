"use client";

import { useActionState, useId, type ReactNode } from "react";

import { Button, cn } from "@/components/ui";

import type { ComposeState } from "./actions";
import { field, labelText } from "./fields";

type Action = (prev: ComposeState, form: FormData) => Promise<ComposeState>;

/**
 * One text and its button. The field empties when the text was accepted (its key is the
 * count of accepted texts) and keeps what was written when it was not.
 */
export function Composer({
  action,
  id,
  label,
  submit,
  pendingLabel = "Enviando…",
  variant = "primary",
  hidden,
  rows = 3,
  tone = "paper",
  children,
  name,
}: {
  action: Action;
  /** The conversation. */
  id: string;
  label: string;
  submit: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary";
  hidden?: Record<string, string>;
  rows?: number;
  /** `night`: inside the team's night panel. */
  tone?: "paper" | "night";
  /** More fields, over the text. */
  children?: ReactNode;
  /** `data-composer`, for tests. */
  name: string;
}) {
  const [state, dispatch, pending] = useActionState<ComposeState, FormData>(
    async (prev, form) => {
      const next = await action(prev, form);
      return next.error ? { ...next, draft: String(form.get("body") ?? "") } : next;
    },
    { sent: 0 },
  );
  const draft = (state as ComposeState & { draft?: string }).draft ?? "";
  const night = tone === "night";
  const fid = useId();
  return (
    <form action={dispatch} className="flex flex-col gap-4" data-composer={name}>
      <input type="hidden" name="id" value={id} />
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <div className="flex flex-col gap-2">
        <label htmlFor={fid} className={labelText}>
          {label}
        </label>
        <textarea
          key={`${state.sent}:${draft}`}
          id={fid}
          name="body"
          required
          maxLength={2000}
          rows={rows}
          defaultValue={draft}
          className={cn(field, "py-3", night && "border-ground! focus-visible:outline-on-night")}
        />
      </div>
      {state.error ? (
        <p role="alert" className="m-0 rounded-block bg-alert-bg p-3 text-14 text-alert-ink">
          {state.error}
        </p>
      ) : null}
      <Button
        type="submit"
        variant={variant}
        disabled={pending}
        className={cn(
          "self-start max-tablet:w-full",
          variant === "primary" && "tablet:w-auto",
          night &&
            "border-ground! text-on-night! hover:bg-night-soft! focus-visible:outline-on-night active:bg-night-soft!",
        )}
      >
        {pending ? pendingLabel : submit}
      </Button>
    </form>
  );
}
