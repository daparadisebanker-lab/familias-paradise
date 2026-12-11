import type { CSSProperties, ReactNode } from "react";

import type { BimesterFormData } from "@/lib/academics/figures";

import { cn } from "../../ui/cn";

/**
 * «La forma del año» (v2 §5): one subject, one child, the four bimesters side by side. A
 * bimester with a result is a block as tall as its step on the scale, in the stage tint
 * with a 2 px night top edge; neighbouring blocks join into one stepped form with body.
 * The bimester in progress has no block yet: its evidence so far stands at the base as
 * small night squares. Later bimesters are a dotted outline. The scale's names run up the
 * left in mono; the value of each block is written under it, so nothing rests on colour.
 *
 * Decorative (aria-hidden): the Figure around it carries the caption, the scale's label
 * and the hidden table built by `bimesterForm()`. Server component, HTML and CSS only.
 */
const ROW = 20; // px per step of the scale

export function BimesterForm({
  data,
  compact = false,
  className,
}: {
  data: BimesterFormData;
  /** Narrower axis labels (values only), for small panels. */
  compact?: boolean;
  className?: string;
}) {
  const height = data.steps * ROW;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "grid min-w-0 gap-x-3",
        compact
          ? "grid-cols-[auto_repeat(4,minmax(0,1fr))]"
          : "grid-cols-[minmax(0,auto)_repeat(4,minmax(0,1fr))]",
        className,
      )}
      style={{ "--form-h": `${height}px` } as CSSProperties}
    >
      {/* Axis: the scale, highest first, one row per step. */}
      <div className="flex flex-col" style={{ height }}>
        {data.levels.map((l) => (
          <div
            key={l.value}
            className="flex items-start justify-end border-t border-line font-mono text-11 leading-4 tracking-[0.06em] whitespace-nowrap text-muted uppercase"
            style={{ height: ROW }}
          >
            {compact ? l.value : l.name}
          </div>
        ))}
      </div>
      {/* The form: four columns sharing one baseline, no gap between blocks. */}
      <div className="col-span-4 grid grid-cols-4" style={{ height }}>
        {data.columns.map((c, i) => {
          const prev = data.columns[i - 1];
          const joined = prev?.state === "resultado" && c.state === "resultado";
          return (
            <div
              key={c.bimester}
              data-state={c.state}
              className="relative flex flex-col justify-end border-b-2 border-night"
            >
              {/* Hairlines of the scale behind the form. */}
              <div
                className="pointer-events-none absolute inset-0 flex flex-col"
                aria-hidden="true"
              >
                {data.levels.map((l) => (
                  <div key={l.value} className="border-t border-line" style={{ height: ROW }} />
                ))}
              </div>
              {c.state === "resultado" && c.step ? (
                <div
                  className={cn(
                    "relative border-t-2 border-night bg-stage-tint",
                    // The outer edges of the form are night; inner joins are drawn as risers.
                    !joined && "border-l-2",
                    data.columns[i + 1]?.state !== "resultado" && "border-r-2",
                  )}
                  style={{ height: c.step * ROW }}
                />
              ) : null}
              {joined && prev?.step && c.step && prev.step !== c.step ? (
                <span
                  className="absolute left-[-1px] w-[2px] bg-night"
                  style={{
                    bottom: Math.min(prev.step, c.step) * ROW,
                    height: Math.abs(prev.step - c.step) * ROW + 2,
                  }}
                />
              ) : null}
              {c.state === "resultado" ? null : c.state === "por_venir" ? (
                <div
                  className="relative mx-[2px] border-x border-t border-dotted border-muted"
                  style={{ height: data.steps * ROW }}
                />
              ) : (
                <div className="relative flex flex-wrap-reverse content-start items-end gap-[3px] px-1 pb-1">
                  {Array.from({ length: c.evidence }, (_, n) => (
                    <span key={n} className="block size-2 rounded-[1px] bg-night" />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {/* Under each column: the bimester and what it holds. */}
      <div />
      <div className="col-span-4 grid grid-cols-4 pt-2">
        {data.columns.map((c) => (
          <div
            key={c.bimester}
            className="flex min-w-0 flex-col items-center gap-1 text-center font-mono text-11 leading-4 tracking-[0.06em] uppercase"
          >
            <span className="text-night">{c.roman}</span>
            <span className="text-muted">
              {c.state === "resultado"
                ? c.value
                : c.state === "en_curso"
                  ? "en curso"
                  : c.state === "por_venir"
                    ? "—"
                    : "sin dato"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The marks this figure draws, for its legend (same markup as `Legend`). */
export function BimesterFormLegend({ className }: { className?: string }) {
  const items: { key: string; mark: ReactNode; label: string }[] = [
    {
      key: "bloque",
      mark: <span className="block h-3 w-6 border-t-2 border-night bg-stage-tint" />,
      label: "Resultado del bimestre",
    },
    {
      key: "evidencia",
      mark: <span className="block size-2 rounded-[1px] bg-night" />,
      label: "Una evidencia del bimestre en curso",
    },
    {
      key: "venir",
      mark: <span className="block h-3 w-6 border-x border-t border-dotted border-muted" />,
      label: "Por venir",
    },
  ];
  return (
    <ul
      aria-label="Leyenda"
      className={cn("m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0", className)}
    >
      {items.map((it) => (
        <li
          key={it.key}
          className="flex min-h-[16px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase"
        >
          <span aria-hidden="true" className="flex w-6 shrink-0 items-center justify-center">
            {it.mark}
          </span>
          {it.label}
        </li>
      ))}
    </ul>
  );
}
