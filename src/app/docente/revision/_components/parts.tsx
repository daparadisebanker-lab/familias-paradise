import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/components/ui";

/**
 * Compact dark action inside a flag or confirmation (V08 "Aceptar la sugerencia"): the
 * page's 56 px primary stays the approval; this one answers the block it sits in.
 */
export function BlockAction({ className, type = "button", ...props }: ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={cn(
        "flex min-h-[44px] items-center justify-center rounded-sm bg-night px-4 text-[15px] font-medium text-on-night transition-[color,background-color,opacity] hover:bg-night-soft disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
import type { CheckState, ReviewState } from "@/lib/review/types";

/** 12 px check cell for list rows (same marks as CheckSquare; the column says which check). */
export function CheckCell({ state, label }: { state: CheckState; label: string }) {
  const word = state === "pass" ? "cumple" : state === "fail" ? "falta" : "no aplica";
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className={cn(
          "block size-3 shrink-0 rounded-sm transition-colors",
          state === "pass" && "border border-ey-deep bg-ey",
          state === "fail" && "border-2 border-gp-deep",
        )}
      />
      <span className="sr-only">
        {label}: {word}.
      </span>
    </span>
  );
}

const STATE: Record<ReviewState, { text: string; className: string }> = {
  lista: { text: "Lista", className: "text-ey-deep" },
  por_revisar: { text: "Por revisar", className: "text-gp-deep" },
  la_escribe_usted: { text: "La escribe usted", className: "text-night" },
  aprobada: { text: "Aprobada", className: "text-ey-deep" },
  aprobar_de_nuevo: { text: "Aprobar de nuevo", className: "text-gp-deep" },
  en_borrador: { text: "En borrador", className: "text-muted" },
  sin_momento: { text: "Sin momento", className: "text-muted" },
  ausente: { text: "Ausente", className: "text-muted" },
  descartada: { text: "Descartada", className: "text-muted" },
  entregada: { text: "Entregada", className: "text-muted" },
};

/** Review state in mono, coloured as DESIGN_GUIDE §3 (jade passes, red-deep needs review). */
export function StateLabel({ state }: { state: ReviewState }) {
  const s = STATE[state];
  return (
    <span
      className={cn(
        "font-mono text-11 font-medium tracking-[0.06em] uppercase transition-colors",
        s.className,
      )}
    >
      {s.text}
    </span>
  );
}

/** Field with a live character count against the content limit. */
export function CountedField({
  id,
  label,
  hint,
  value,
  max,
  onChange,
  rows = 3,
  serif = false,
  required = false,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  value: string;
  max: number;
  onChange: (v: string) => void;
  rows?: number;
  serif?: boolean;
  required?: boolean;
}) {
  const n = [...value].length;
  const over = n > max;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={id}
          className="font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase"
        >
          {label}
        </label>
        <span
          id={`${id}-count`}
          className={cn(
            "shrink-0 font-mono text-11 tracking-[0.06em] whitespace-nowrap",
            over ? "font-medium text-gp-deep" : "text-muted",
          )}
        >
          {n} de {max}
          {over ? <span className="sr-only"> · sobran {n - max} caracteres</span> : null}
        </span>
      </div>
      {hint ? <div className="text-14 text-muted">{hint}</div> : null}
      <textarea
        id={id}
        value={value}
        rows={rows}
        required={required}
        aria-invalid={over || undefined}
        aria-describedby={`${id}-count`}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "w-full resize-y rounded-sm border bg-paper px-4 py-3 text-night outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-night",
          over ? "border-gp-deep" : "border-line",
          serif ? "font-voice text-20 leading-[1.2] font-medium" : "text-16",
        )}
      />
    </div>
  );
}
