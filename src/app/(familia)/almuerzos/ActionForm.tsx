"use client";

import { startTransition, useActionState, type ReactNode } from "react";

import type { LunchState } from "./actions";

/**
 * A form that says, in place, why the school's rules refused it. Submitted by hand once
 * hydrated: React would clear the boxes after a refusal, and an allergen marked and then
 * silently unmarked is a danger.
 */
export function ActionForm({
  action,
  className,
  children,
}: {
  action: (state: LunchState, form: FormData) => Promise<LunchState>;
  className?: string;
  children: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, { error: null });
  return (
    <form
      action={dispatch}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => dispatch(form));
      }}
      className={className}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state.error ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
