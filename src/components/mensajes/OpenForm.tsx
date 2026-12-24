"use client";

import { useActionState } from "react";

import { Button, cn } from "@/components/ui";
import { TOPICS } from "@/lib/conversations/model";

import { openFamilyAction, openStaffAction, type ComposeState } from "./actions";
import { field, labelText } from "./fields";

type Option = { value: string; label: string; group?: string };

/** The first message: about whom, the topic, a subject and the text. Kept if it fails. */
export function OpenForm({
  side,
  options,
  selected,
  promise,
}: {
  side: "familia" | "colegio";
  /** Children (family), or student and guardian pairs (staff). */
  options: Option[];
  selected?: string;
  promise: string;
}) {
  const family = side === "familia";
  const [state, dispatch, pending] = useActionState<
    ComposeState & { kept?: Record<string, string> },
    FormData
  >(
    async (prev, form) => {
      const next = await (family ? openFamilyAction : openStaffAction)(prev, form);
      return {
        ...next,
        kept: Object.fromEntries([...form].map(([k, v]) => [k, String(v)])),
      };
    },
    { sent: 0 },
  );
  const kept = state.kept ?? {};
  const who = family ? "studentId" : "familia";
  const groups = [...new Set(options.map((o) => o.group))];
  return (
    <form
      // A refused text comes back into its fields.
      key={JSON.stringify(kept)}
      action={dispatch}
      className="flex max-w-[640px] flex-col gap-6"
      data-open-form={side}
    >
      {family && options.length === 1 ? (
        <input type="hidden" name={who} value={options[0]!.value} />
      ) : (
        <label className="flex flex-col gap-2">
          <span className={labelText}>{family ? "Sobre" : "Familia"}</span>
          <select name={who} required defaultValue={kept[who] ?? selected ?? ""} className={field}>
            {family ? null : (
              <option value="" disabled>
                Elija un estudiante
              </option>
            )}
            {groups.map((g) => {
              const items = options
                .filter((o) => o.group === g)
                .map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ));
              return g ? (
                <optgroup key={g} label={g}>
                  {items}
                </optgroup>
              ) : (
                items
              );
            })}
          </select>
        </label>
      )}
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className={cn(labelText, "pb-2")}>Tema</legend>
        <div className="flex flex-wrap gap-1">
          {Object.entries(TOPICS).map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-[44px] cursor-pointer items-center rounded-pill border border-line px-4 text-14 font-medium transition-state has-[:checked]:border-night has-[:checked]:bg-night has-[:checked]:text-on-night has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
            >
              <input
                type="radio"
                name="topic"
                value={value}
                defaultChecked={(kept.topic ?? "aprendizaje") === value}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-2">
        <span className={labelText}>Asunto</span>
        <input
          name="subject"
          required
          minLength={3}
          maxLength={100}
          defaultValue={kept.subject}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className={labelText}>Mensaje</span>
        <textarea
          name="body"
          required
          maxLength={2000}
          rows={6}
          defaultValue={kept.body}
          className={cn(field, "py-3")}
        />
      </label>
      {state.error ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
      <p className="m-0 text-14 text-muted">{promise}</p>
      <Button type="submit" disabled={pending}>
        {pending ? "Enviando…" : "Enviar"}
      </Button>
    </form>
  );
}
