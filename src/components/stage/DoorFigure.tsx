import type { Stage } from "@/lib/domain/enums";

import { cn } from "../ui/cn";

/**
 * A door's lead figure: one small shape from real rows, drawn in the stage's inflection
 * (VISUAL_VISION §3: every mark is a record the system holds; never a score). Shape carries
 * meaning, never colour alone; the caption says what it counts, in words.
 *
 * - `dias`: this week's school days (attendance): present filled, absent open, no class a
 *   dash, days to come dotted. Early Years' natural figure: pebbles.
 * - `momentos`: the school year's weeks so far, a module per week with a delivered Momento.
 *   Global Primary's natural figure: night modules on the red tile.
 * - `ascend`: Paradise Ascend's three steps (Explora · Compara · Decide y postula), from 3.º
 *   of Global Secondary, only if the data holds it. A fine line with three stations.
 */
export type DoorFigureData =
  | {
      kind: "dias";
      days: {
        label: string;
        /** `sin_registro`: a school day gone by that the section has not recorded (a small dot). */
        state: "presente" | "ausente" | "sin_clases" | "por_venir" | "sin_registro";
      }[];
      caption: string;
    }
  | {
      kind: "momentos";
      weeks: { number: number; state: "momento" | "sin" | "feriado" }[];
      caption: string;
    }
  | { kind: "ascend"; step: 0 | 1 | 2; caption: string };

const ASCEND_STEPS = ["Explora", "Compara", "Decide y postula"];

export function DoorFigure({ stage, figure }: { stage: Stage; figure: DoorFigureData }) {
  if (figure.kind === "dias") return <Days stage={stage} figure={figure} />;
  if (figure.kind === "momentos") return <Weeks stage={stage} figure={figure} />;
  return <Ascend figure={figure} />;
}

function Days({
  stage,
  figure,
}: {
  stage: Stage;
  figure: Extract<DoorFigureData, { kind: "dias" }>;
}) {
  const s = stage === "early_years" ? 28 : 16;
  return (
    <figure className="m-0 flex flex-col gap-2" data-door-figure="dias">
      <ol className="m-0 flex list-none gap-2 p-0" aria-hidden="true">
        {figure.days.map((d, i) => (
          <li key={i} className="flex flex-col items-center gap-1">
            <svg width={s} height={s} viewBox="0 0 28 28" className="block">
              {d.state === "presente" ? (
                <rect
                  x="1"
                  y="1"
                  width="26"
                  height="26"
                  rx={stage === "early_years" ? 10 : 2}
                  fill="currentColor"
                />
              ) : d.state === "ausente" ? (
                <rect
                  x="2.5"
                  y="2.5"
                  width="23"
                  height="23"
                  rx={stage === "early_years" ? 9 : 2}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                />
              ) : d.state === "por_venir" ? (
                <rect
                  x="2"
                  y="2"
                  width="24"
                  height="24"
                  rx={stage === "early_years" ? 9 : 2}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="2 3"
                />
              ) : d.state === "sin_registro" ? (
                <rect x="11" y="11" width="6" height="6" rx="1" fill="currentColor" />
              ) : (
                <path d="M6 14H22" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              )}
            </svg>
            <span className="font-mono text-11 leading-none tracking-[0.06em] uppercase">
              {d.label}
            </span>
          </li>
        ))}
      </ol>
      <figcaption className="font-mono text-11 leading-[1.4] tracking-[0.06em] uppercase">
        {figure.caption}
      </figcaption>
    </figure>
  );
}

function Weeks({
  stage,
  figure,
}: {
  stage: Stage;
  figure: Extract<DoorFigureData, { kind: "momentos" }>;
}) {
  const primary = stage === "global_primary";
  return (
    <figure className="m-0 flex flex-col gap-3" data-door-figure="momentos">
      <figcaption
        className={cn(
          primary
            ? "font-voice text-24 leading-[1.1] font-semibold"
            : "font-mono text-11 leading-[1.4] tracking-[0.06em] uppercase",
        )}
      >
        {figure.caption}
      </figcaption>
      <ol className="m-0 flex list-none flex-wrap gap-1 p-0" aria-hidden="true">
        {figure.weeks.map((w) => (
          <li key={w.number}>
            <svg width="14" height="14" viewBox="0 0 14 14" className="block">
              {w.state === "momento" ? (
                // The stage mark: a module with its lower-right step.
                <path d="M0 0H14V10.5H7V14H0Z" fill="currentColor" />
              ) : w.state === "feriado" ? (
                <path d="M2 7H12" stroke="currentColor" strokeWidth="2" />
              ) : (
                <rect
                  x="1"
                  y="1"
                  width="12"
                  height="12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              )}
            </svg>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Ascend({ figure }: { figure: Extract<DoorFigureData, { kind: "ascend" }> }) {
  return (
    <figure className="m-0 flex flex-col gap-3" data-door-figure="ascend">
      <figcaption className="fp-muted font-mono text-11 leading-[1.4] tracking-[0.06em] uppercase">
        {figure.caption}
      </figcaption>
      <div className="relative" aria-hidden="true">
        <svg viewBox="0 0 300 14" preserveAspectRatio="none" className="block h-[14px] w-full">
          <line
            x1="7"
            y1="7"
            x2="293"
            y2="7"
            stroke="var(--gs)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <ol className="absolute inset-0 m-0 flex list-none justify-between p-0">
          {ASCEND_STEPS.map((label, i) => (
            <li key={label} className="flex items-center">
              <span
                className={cn(
                  "block size-[14px] rounded-mark",
                  i < figure.step && "bg-on-night",
                  i === figure.step && "bg-gs",
                  i > figure.step && "border border-on-night-muted bg-night",
                )}
              />
            </li>
          ))}
        </ol>
      </div>
      <ol className="m-0 flex list-none justify-between gap-2 p-0">
        {ASCEND_STEPS.map((label, i) => (
          <li
            key={label}
            className={cn(
              "font-mono text-11 leading-[1.3] tracking-[0.06em] uppercase",
              i === 1 && "text-center",
              i === 2 && "text-right",
              i === figure.step ? "font-medium" : "fp-muted",
            )}
          >
            {label}
          </li>
        ))}
      </ol>
    </figure>
  );
}
