"use client";

import { useActionState } from "react";

import { Button, Record, cn } from "@/components/ui";

import { markAttendanceAction, type AttendanceState } from "./actions";

type Status = "presente" | "tardanza" | "falta_justificada" | "falta";

const OPTIONS: { value: Status; label: string; short: string }[] = [
  { value: "presente", label: "Presente", short: "P" },
  { value: "tardanza", label: "Tarde", short: "T" },
  { value: "falta_justificada", label: "Falta justificada", short: "FJ" },
  { value: "falta", label: "Falta", short: "F" },
];

export interface AttendanceRow {
  id: string;
  name: string;
  status: Status | null;
}

/**
 * Today's attendance in one pass: every student starts as «Presente» (or as recorded), the
 * teacher taps only the exceptions and saves once. Native radios, so it works before the
 * page hydrates and with a keyboard; each option is a 44 px target that shows its initials and says its whole name. A chosen exception is
 * a night block; «Presente» stays quiet so the exceptions stand out down the list.
 */
export function AttendanceForm({
  sectionId,
  rows,
  saved,
}: {
  sectionId: string;
  rows: AttendanceRow[];
  saved: boolean;
}) {
  const [state, dispatch, pending] = useActionState<AttendanceState, FormData>(
    markAttendanceAction,
    { status: "idle" },
  );
  return (
    <form action={dispatch} className="flex flex-col gap-6" data-attendance-form>
      <input type="hidden" name="sectionId" value={sectionId} />
      {/* The key once, above the list; each row then needs only the initials. */}
      <ul
        aria-hidden="true"
        className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-14 text-muted"
        data-attendance-key
      >
        {OPTIONS.map((o) => (
          <li key={o.value}>
            <strong className="font-semibold text-night">{o.short}</strong> {o.label}
          </li>
        ))}
      </ul>
      <ol className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6">
        {rows.map((r) => (
          <li key={r.id} className="border-t border-line py-3 first:border-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <span
                aria-hidden="true"
                className="min-w-[96px] flex-1 leading-[1.25] font-semibold max-tablet:text-14"
              >
                {r.name}
              </span>
              <fieldset className="m-0 flex shrink-0 gap-1 rounded-pill border-0 bg-ground p-1">
                <legend className="sr-only">{r.name}</legend>
                {OPTIONS.map((o) => (
                  <label
                    key={o.value}
                    title={o.label}
                    className={cn(
                      "flex size-[44px] cursor-pointer items-center justify-center rounded-pill text-14 leading-none font-semibold transition-state has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 tablet:w-[64px]",
                      o.value === "presente"
                        ? "text-muted has-[:checked]:surface-button has-[:checked]:text-night"
                        : "has-[:checked]:bg-night has-[:checked]:surface-control has-[:checked]:text-on-night",
                    )}
                  >
                    <input
                      type="radio"
                      name={`a:${r.id}`}
                      value={o.value}
                      defaultChecked={(r.status ?? "presente") === o.value}
                      className="sr-only"
                    />
                    <span aria-hidden="true">{o.short}</span>
                    <span className="sr-only">{o.label}</span>
                  </label>
                ))}
              </fieldset>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-3 lg:max-w-[420px]">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : saved ? "Guardar cambios" : "Guardar asistencia de hoy"}
        </Button>
        <div role="status" aria-live="polite" className="min-h-[20px]">
          {state.status === "saved" ? <Record tone="inherit">{state.message}</Record> : null}
          {state.status === "error" ? (
            <p role="alert" className="m-0 text-14 text-danger">
              {state.error}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  );
}
