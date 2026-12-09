"use client";

import { useActionState, type ReactNode } from "react";

import { Button } from "@/components/ui";

import type { FormState } from "./actions";

/**
 * A form around one server action: hidden fields, one button, the refusal as an alert.
 * Used for withdraw, undo-decline, talk requests and goal sharing.
 */
export function ActionForm({
  action,
  label,
  pendingLabel = "Un momento…",
  variant = "secondary",
  hidden,
  context,
  children,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  label: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "text";
  hidden?: Record<string, string>;
  /** Read after the label by screen readers when several buttons share a label. */
  context?: string;
  children?: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={dispatch} className="flex flex-col gap-3">
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      {state.error ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
      <Button
        type="submit"
        variant={variant}
        disabled={pending}
        className={variant === "text" ? "justify-start" : undefined}
      >
        <span>
          {pending ? pendingLabel : label}
          {context ? <span className="sr-only"> {context}</span> : null}
        </span>
      </Button>
    </form>
  );
}
