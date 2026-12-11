import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { countNoun, fillFraction, scaleMax } from "@/lib/viz";

import { cn } from "../ui/cn";
import { Knot } from "./marks";

/** Where a step of a path stands (state mode). */
export type StepState = "hecho" | "actual" | "pendiente";

/** One step. Give every step an `n` for a counted path, or a `state` for a path of stages. */
export interface Step {
  key: string;
  /** "Aprobadas", "Explora". */
  label: string;
  /** Count mode: how many records reached this step. */
  n?: number;
  /**
   * Count mode: the whole this step is counted out of, written beside the count as «99 de
   * 150» (the bar keeps the figure's own scale, `of` of the path). Never a percentage.
   */
  of?: number;
  /** State mode: done, where the person is now, or still to come. */
  state?: StepState;
  /** A mono note under the label ("antes del lunes", "hasta junio"). */
  note?: string;
  /** Where the step leads. */
  href?: string;
}

/** Props of `Steps`. */
export interface StepsProps {
  /** The path, in order. */
  steps: Step[];
  /** Count mode: what a full bar stands for (enrolled); default the largest count. */
  of?: number;
  /** Count mode: the noun counted, for screen readers ({ one: "Momento", other: "Momentos" }). */
  unit?: { one: string; other: string };
  /** `neutral` (default): muted bars, for staff and leadership. `stage`: the stage colour. */
  tone?: "neutral" | "stage";
  /** Names the list for screen readers ("El recorrido de la semana"). */
  label: string;
  className?: string;
}

const STATE_WORD: Record<StepState, string> = {
  hecho: "hecho",
  actual: "ahora",
  pendiente: "por venir",
};

function Wrap({
  href,
  className,
  children,
}: {
  href?: string;
  className: string;
  children: ReactNode;
}) {
  return href ? (
    <Link
      href={href}
      prefetch={false}
      className={cn(className, "transition-state hover:bg-(--viz-hover)")}
    >
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

function Counted({
  steps,
  of,
  unit,
  tone,
}: Required<Pick<StepsProps, "steps" | "tone">> & Pick<StepsProps, "of" | "unit">) {
  const max = of ?? scaleMax(steps.map((s) => s.n ?? 0));
  const bar = tone === "stage" ? "border border-stage-deep bg-stage" : "bg-muted";
  return (
    <ol
      className="m-0 flex list-none flex-col p-0 @min-[560px]:grid @min-[560px]:grid-cols-[repeat(var(--n),minmax(0,1fr))] @min-[560px]:gap-x-[2px]"
      style={{ "--n": steps.length } as CSSProperties}
    >
      {steps.map((s, i) => {
        const n = s.n ?? 0;
        const width = `${(fillFraction(n, max) * 100).toFixed(2)}%`;
        const counted = unit ? countNoun(n, unit.one, unit.other) : String(n);
        const words =
          s.of === undefined ? counted : `${n} de ${s.of}${unit ? ` ${unit.other}` : ""}`;
        const whole =
          s.of === undefined ? null : (
            <span aria-hidden="true" className="font-ui text-14 font-medium text-muted">
              {" "}
              de {s.of}
            </span>
          );
        return (
          <li key={s.key} className="min-w-0">
            {/* Narrow: a row per step, the count right, the bar under. */}
            <Wrap
              href={s.href}
              className="flex flex-col gap-2 border-t border-line py-3 text-night no-underline @min-[560px]:hidden"
            >
              <span className="flex items-baseline justify-between gap-4">
                <span className="flex min-w-0 items-baseline gap-3">
                  <span aria-hidden="true" className="font-mono text-11 text-muted">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-14 leading-[1.4] font-medium">{s.label}</span>
                    {s.note ? (
                      <span className="font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase">
                        {s.note}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="shrink-0 text-16 font-semibold tabular-nums">
                  <span aria-hidden="true">{n}</span>
                  {whole}
                  <span className="sr-only">{words}</span>
                </span>
              </span>
              <span aria-hidden="true" className="block h-2">
                {n > 0 ? (
                  <span
                    className={cn("block h-full min-w-[2px] rounded-mark", bar)}
                    style={{ width }}
                  />
                ) : null}
              </span>
            </Wrap>
            {/* Wide: a column per step; the bars make the stairs. */}
            <Wrap
              href={s.href}
              className="hidden h-full flex-col gap-2 pb-2 text-night no-underline @min-[560px]:flex"
            >
              <span className="pr-2 font-voice text-30 leading-none font-semibold [font-variant-numeric:lining-nums]">
                <span aria-hidden="true">{n}</span>
                {whole}
                <span className="sr-only">{words}</span>
              </span>
              <span aria-hidden="true" className="relative block h-24 border-b border-line">
                {n > 0 ? (
                  <span
                    className={cn(
                      "rounded-t-sm absolute inset-x-0 bottom-0 block min-h-[2px]",
                      bar,
                    )}
                    style={{ height: `${(fillFraction(n, max) * 100).toFixed(2)}%` }}
                  />
                ) : null}
              </span>
              <span className="pr-2 text-14 leading-[1.3] font-medium">{s.label}</span>
              {s.note ? (
                <span className="pr-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase">
                  {s.note}
                </span>
              ) : null}
            </Wrap>
          </li>
        );
      })}
    </ol>
  );
}

function StateMarkFor({ state }: { state: StepState }) {
  if (state === "actual") return <Knot size={16} />;
  if (state === "hecho")
    return <span aria-hidden="true" data-state="aprobado" className="fp-state" />;
  return <span aria-hidden="true" className="fp-absent" />;
}

/** A line half: solid night where the path was walked, dotted muted where it is still to come. */
function Half({ walked, side }: { walked: boolean; side: "left" | "right" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute top-1/2 w-1/2 border-t",
        side === "left" ? "left-0" : "right-0",
        walked ? "border-night" : "border-dotted border-muted",
      )}
    />
  );
}

function Staged({ steps, vertical }: { steps: Step[]; vertical: boolean }) {
  const reached = (s: Step | undefined) => !!s && s.state !== "pendiente";
  if (vertical)
    return (
      <ol className="m-0 flex list-none flex-col p-0">
        {steps.map((s, i) => {
          const state = s.state ?? "pendiente";
          return (
            <li key={s.key}>
              <Wrap
                href={s.href}
                className="grid grid-cols-[24px_minmax(0,1fr)] gap-3 text-night no-underline"
              >
                <span aria-hidden="true" className="relative flex justify-center">
                  {i > 0 ? (
                    <span
                      className={cn(
                        "absolute top-0 h-[22px] border-l",
                        reached(s) ? "border-night" : "border-dotted border-muted",
                      )}
                    />
                  ) : null}
                  {i < steps.length - 1 ? (
                    <span
                      className={cn(
                        "absolute top-[22px] bottom-0 border-l",
                        reached(steps[i + 1]) ? "border-night" : "border-dotted border-muted",
                      )}
                    />
                  ) : null}
                  <span className="relative mt-4 flex size-3 items-center justify-center">
                    <StateMarkFor state={state} />
                  </span>
                </span>
                <span className="flex min-h-[44px] flex-col justify-center gap-1 py-2">
                  <span
                    className={cn(
                      "text-14 leading-[1.3]",
                      state === "actual" ? "font-semibold" : "font-medium",
                    )}
                  >
                    {s.label}
                    <span className="sr-only"> · {STATE_WORD[state]}</span>
                  </span>
                  {s.note ? (
                    <span className="font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase">
                      {s.note}
                    </span>
                  ) : null}
                </span>
              </Wrap>
            </li>
          );
        })}
      </ol>
    );
  return (
    <ol
      className="m-0 grid list-none grid-cols-[repeat(var(--n),minmax(0,1fr))] p-0"
      style={{ "--n": steps.length } as CSSProperties}
    >
      {steps.map((s, i) => {
        const state = s.state ?? "pendiente";
        return (
          <li key={s.key} className="min-w-0">
            <Wrap
              href={s.href}
              className="flex min-h-[44px] flex-col gap-2 pb-2 text-night no-underline"
            >
              <span aria-hidden="true" className="relative flex h-6 items-center">
                {i > 0 ? <Half walked={reached(s)} side="left" /> : null}
                {i < steps.length - 1 ? <Half walked={reached(steps[i + 1])} side="right" /> : null}
                <span className="relative flex w-full justify-center">
                  <StateMarkFor state={state} />
                </span>
              </span>
              <span className="px-1 text-center">
                <span
                  className={cn(
                    "block text-14 leading-[1.3]",
                    state === "actual" ? "font-semibold" : "font-medium",
                  )}
                >
                  {s.label}
                  <span className="sr-only"> · {STATE_WORD[state]}</span>
                </span>
                {state === "actual" || s.note ? (
                  <span
                    className={cn(
                      "mt-1 block font-mono text-11 leading-[1.5] tracking-[0.06em] uppercase",
                      state === "actual" ? "text-night" : "text-muted",
                    )}
                  >
                    {s.note ?? "Ahora"}
                  </span>
                ) : null}
              </span>
            </Wrap>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * A stepped path (VISUAL_VISION §6): the week's pipeline as counts (moments captured →
 * drafted → approved → delivered → opened before Monday → replied: the bars make a
 * staircase, a row per step under 560 px), or a path of stages as states (Paradise Ascend:
 * Explora · Compara · Decide y postula) with done steps in night, the present step as a
 * stage knot and the steps to come dotted. Server component.
 */
export function Steps({ steps, of, unit, tone = "neutral", label, className }: StepsProps) {
  const counted = steps.length > 0 && steps.every((s) => typeof s.n === "number");
  return (
    <div role="group" aria-label={label} className={cn("@container min-w-0", className)}>
      {counted ? (
        <Counted steps={steps} of={of} unit={unit} tone={tone} />
      ) : steps.length <= 4 ? (
        <Staged steps={steps} vertical={false} />
      ) : (
        <>
          <div className="@min-[560px]:hidden">
            <Staged steps={steps} vertical />
          </div>
          <div className="hidden @min-[560px]:block">
            <Staged steps={steps} vertical={false} />
          </div>
        </>
      )}
    </div>
  );
}
