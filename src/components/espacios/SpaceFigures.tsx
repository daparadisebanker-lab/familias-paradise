import type { CSSProperties, ReactNode } from "react";

import type { DayMark, SpaceFigure as Figure, SpaceSurface } from "@/lib/family/spaces/types";

import { DateBlock } from "../calendar/DateBlock";
import { cn } from "../ui/cn";
import { CasaMark, Knot } from "../viz/marks";

/**
 * The lead figure of each space panel: hand-built marks of the same family as the hilo,
 * the attendance month and the date block (docs/DESIGN_GUIDE.md «Espacios y paneles»).
 * Decorative (aria-hidden): the panel's live sentence carries the words. Ink is
 * `currentColor` (night on paper and on the stage tint, on-night on night); the only
 * colour is the stage knot, a filled square with its deep edge, used as a background.
 * Every figure fills the same box: 64 px tall on a phone, 96 px from 1024 px.
 */

const BOX = "relative h-16 w-full min-w-0 lg:h-24";

/** Soft ink per surface: the muted token on paper, night on the tint, on-night-muted on night. */
export const SOFT_INK: Record<SpaceSurface, string> = {
  paper: "text-muted",
  stage: "text-night",
  night: "text-on-night-muted",
};

export function SpaceFigure({
  figure,
  surface,
  className,
}: {
  figure: Figure;
  surface: SpaceSurface;
  className?: string;
}) {
  let body: ReactNode;
  switch (figure.kind) {
    case "asistencia":
      body = <Asistencia weeks={figure.weeks} />;
      break;
    case "evidencias":
      body = <Evidencias columns={figure.columns} />;
      break;
    case "metas":
      body = <Metas lanes={figure.lanes} today={figure.today} surface={surface} />;
      break;
    case "ascend":
      body = <Ascend steps={figure.steps} active={figure.active} />;
      break;
    case "conversacion":
      body = <Conversacion weeks={figure.weeks} surface={surface} />;
      break;
    case "bimestres":
      body = <Bimestres bimesters={figure.bimesters} />;
      break;
    case "meses":
      body = <Meses months={figure.months} />;
      break;
    case "fecha":
      body = <Fecha date={figure.date} activities={figure.activities} surface={surface} />;
      break;
  }
  return (
    <div
      aria-hidden="true"
      data-figure={figure.kind}
      className={cn(BOX, figure.kind === "metas" && "h-24", className)}
    >
      {body}
    </div>
  );
}

/** A dashed baseline: the figure's frame when there is nothing to draw yet. */
function EmptyBase() {
  return (
    <span className="absolute inset-x-0 bottom-0 block border-t border-dashed border-current" />
  );
}

/* ── Bienestar: the month's school days, one bar per day, grouped by week ─────────────── */

function Asistencia({ weeks }: { weeks: (DayMark | null)[][] }) {
  if (weeks.length === 0) return <EmptyBase />;
  return (
    <div className="flex h-full items-end gap-2 lg:gap-4">
      {weeks.map((week, i) => (
        <div
          key={i}
          className="flex h-full max-w-[76px] min-w-0 flex-1 items-end gap-[2px] lg:gap-1"
        >
          {week.map((d, j) => (
            <DayBar key={j} mark={d} />
          ))}
        </div>
      ))}
    </div>
  );
}

function DayBar({ mark }: { mark: DayMark | null }) {
  // Each day takes an equal share of its week, up to 12 px: the month fits from 320 px.
  const slot = "flex h-full max-w-3 min-w-0 flex-1 items-end justify-center";
  switch (mark) {
    case "presente":
      return (
        <span className={slot}>
          <span className="block h-full w-full rounded-[1px] bg-current" />
        </span>
      );
    case "tardanza":
      return (
        <span className={slot}>
          <span className="block h-3/5 w-full rounded-[1px] bg-current" />
        </span>
      );
    case "falta":
      return (
        <span className={slot}>
          <span className="block h-full w-full rounded-[1px] border border-current" />
        </span>
      );
    case "sin_registro":
      return (
        <span className={slot}>
          <span className="block size-1 rounded-[1px] bg-current" />
        </span>
      );
    case "por_venir":
      return (
        <span className={slot}>
          <span className="block w-full border-b border-dotted border-current" />
        </span>
      );
    case "sin_clase":
      return (
        <span className={slot}>
          <span className="block w-full border-b border-current opacity-40" />
        </span>
      );
    default:
      return <span className={slot} />;
  }
}

/* ── Aprendizajes: one column per subject, one square per evidence this bimester ──────── */

function Evidencias({ columns }: { columns: { n: number; fresh: number }[] }) {
  if (columns.length === 0) return <EmptyBase />;
  return (
    <div className="flex h-full items-end justify-between gap-1 border-b border-current">
      {columns.map((c, i) => {
        // Bottom to top: the older evidence in ink, the new since Monday as stage knots on
        // top. A phone shows the newest four of a column; the full count from 1024 px.
        const items = [
          ...Array.from({ length: c.n - c.fresh }, () => false),
          ...Array.from({ length: c.fresh }, () => true),
        ];
        return (
          <div key={i} className="flex w-3 flex-col-reverse items-center gap-1 pb-1">
            {items.length === 0 ? <span className="block h-px w-3 bg-current opacity-40" /> : null}
            {items.map((fresh, k) =>
              fresh ? (
                <Knot key={k} className={cn(k < items.length - 4 && "hidden lg:block")} />
              ) : (
                <span
                  key={k}
                  className={cn(
                    "block size-3 shrink-0 rounded-mark bg-current",
                    k < items.length - 4 && "hidden lg:block",
                  )}
                />
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ── Mapa Personal: the four questions as lanes; a shared goal is a solid line ─────────── */

const LANE_SHORT = { ser: "Ser", oficio: "Oficio", caracter: "Carácter", contribucion: "Contrib." };

function Metas({
  lanes,
  today,
  surface,
}: {
  lanes: { question: keyof typeof LANE_SHORT; shared: boolean; marks: number[] }[];
  today: number | null;
  surface: SpaceSurface;
}) {
  const end = today ?? 1;
  return (
    <div className="relative grid h-full grid-cols-[64px_minmax(0,1fr)] grid-rows-4 items-center lg:grid-cols-[80px_minmax(0,1fr)]">
      {lanes.map((lane) => (
        <Lane key={lane.question} lane={lane} end={end} surface={surface} />
      ))}
      {today !== null ? (
        <span className="pointer-events-none absolute inset-y-0 right-0 left-16 lg:left-[80px]">
          <span
            className="absolute inset-y-0 block w-px bg-current"
            style={{ left: `${(today * 100).toFixed(2)}%` }}
          />
        </span>
      ) : null}
    </div>
  );
}

function Lane({
  lane,
  end,
  surface,
}: {
  lane: { question: keyof typeof LANE_SHORT; shared: boolean; marks: number[] };
  end: number;
  surface: SpaceSurface;
}) {
  // A lane the student did not share is left empty: never dashed, never hinted at. The
  // dashed line belongs to the student's own map (a private goal); a family never sees one.
  return (
    <>
      <span
        className={cn(
          "font-mono text-11 leading-none tracking-[0.06em] uppercase",
          lane.shared ? "font-medium" : SOFT_INK[surface],
        )}
        style={{ gridColumn: 1 }}
      >
        {LANE_SHORT[lane.question]}
      </span>
      <span className="relative block h-3" style={{ gridColumn: 2 }}>
        {lane.shared ? (
          <>
            <span
              className="absolute top-1/2 left-0 block h-[2px] -translate-y-1/2 bg-current"
              style={{ width: `${(end * 100).toFixed(2)}%` }}
            />
            <span
              className="absolute top-1/2 right-0 block border-t border-dotted border-current"
              style={{ left: `${(end * 100).toFixed(2)}%` }}
            />
            {lane.marks.map((m, i) => (
              <span
                key={i}
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${(m * 100).toFixed(2)}%` }}
              >
                <Knot />
              </span>
            ))}
          </>
        ) : null}
      </span>
    </>
  );
}

/* ── Futuro: the four stages of Paradise Ascend as rising steps ───────────────────────── */

function Ascend({
  steps,
  active,
}: {
  steps: { label: string; state: "hecho" | "actual" | "pendiente" }[];
  active: boolean;
}) {
  if (steps.length === 0) return <EmptyBase />;
  return (
    <div className="flex h-full items-end gap-1">
      {steps.map((s, i) => {
        // The steps climb within the room the labels leave (up to two lines of 11 px).
        const height = { "--f": `${(i + 1) / steps.length}` } as CSSProperties;
        return (
          <div key={s.label} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1">
            <span
              className={cn(
                // Wraps rather than cuts: «Decide y postula» takes two lines on a phone.
                "block font-mono text-11 leading-[1.15] tracking-[0.06em] break-words uppercase",
                s.state === "actual" && "font-medium",
              )}
            >
              {s.label}
            </span>
            <span
              style={height}
              className={cn(
                "block h-[max(6px,calc((100%_-_30px)*var(--f)))] w-full shrink-0 rounded-mark",
                !active || s.state === "pendiente"
                  ? "border border-dotted border-current"
                  : s.state === "hecho"
                    ? "bg-current"
                    : "border border-stage-deep bg-stage",
              )}
            />
          </div>
        );
      })}
    </div>
  );
}

/* ── Comunicación: the last weeks; a knot when the Momento came, a house when you replied ─ */

function Conversacion({
  weeks,
  surface,
}: {
  weeks: { week: number; momento: boolean; replied: boolean; read: boolean }[];
  surface: SpaceSurface;
}) {
  if (weeks.length === 0) return <EmptyBase />;
  return (
    <div className="flex h-full items-end justify-between gap-1 border-b border-current pb-1 lg:justify-start lg:gap-6">
      {weeks.map((w) => (
        <div key={w.week} className="flex max-w-6 min-w-0 flex-1 flex-col items-center gap-2">
          <span className="flex h-3 items-center">
            {w.momento ? <Knot /> : <span className="block size-1 bg-current opacity-40" />}
          </span>
          <span className="flex h-3 items-center">
            {w.replied ? (
              w.read ? (
                <CasaMark size={12} className="fill-current" />
              ) : (
                <svg viewBox="0 0 10 10" className="block size-3" focusable="false">
                  <path
                    d="M5 1.1 9.4 4.7V9.4H0.6V4.7Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                  />
                </svg>
              )
            ) : null}
          </span>
          <span
            className={cn(
              "font-mono text-11 leading-none tracking-[0.06em] tabular-nums",
              SOFT_INK[surface],
            )}
          >
            {w.week}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── Resumen: the four bimesters, the one in course filled by its weeks so far ────────── */

function Bimestres({
  bimesters,
}: {
  bimesters: { roman: string; state: "hecho" | "en_curso" | "por_venir"; fill: number }[];
}) {
  if (bimesters.length === 0) return <EmptyBase />;
  return (
    <div className="grid h-full grid-cols-4 gap-2 lg:gap-3">
      {bimesters.map((b) => (
        <div key={b.roman} className="flex h-full min-w-0 flex-col gap-1">
          <span
            className={cn(
              "relative block min-h-0 flex-1 overflow-hidden rounded-mark",
              b.state === "hecho" && "bg-current",
              b.state === "en_curso" && "border border-current",
              b.state === "por_venir" && "border border-dotted border-current",
            )}
          >
            {b.state === "en_curso" ? (
              <span
                className="absolute inset-x-0 bottom-0 block border-t border-stage-deep bg-stage"
                style={{ height: `${Math.round(b.fill * 100)}%` }}
              />
            ) : null}
          </span>
          <span
            className={cn(
              "font-mono text-11 leading-none tracking-[0.06em]",
              b.state === "en_curso" && "font-medium",
            )}
          >
            {b.roman}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── Ruta de familias: the school year's months, this one marked ──────────────────────── */

function Meses({
  months,
}: {
  months: { label: string; state: "hecho" | "ahora" | "por_venir" }[];
}) {
  if (months.length === 0) return <EmptyBase />;
  return (
    <div className="flex h-full items-end gap-1">
      {months.map((m) => (
        <div key={m.label} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1">
          <span className="flex w-full flex-1 items-end">
            <span
              className={cn(
                "block w-full rounded-mark",
                m.state === "hecho" && "h-2 bg-current",
                m.state === "ahora" && "h-full border border-stage-deep bg-stage",
                m.state === "por_venir" && "h-2 border border-dotted border-current",
              )}
            />
          </span>
          <span
            className={cn(
              "font-mono text-11 leading-none tracking-[0.06em] uppercase",
              m.state === "ahora" && "font-medium",
            )}
          >
            {/* By the panel's width (a container query), not the screen's: a narrow panel
                of a four-column world reads one letter a month. */}
            <span className="@min-[26rem]:hidden">{m.label.slice(0, 1)}</span>
            <span className="hidden @min-[26rem]:inline">{m.label.slice(0, 3)}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── Comunidad: the next date as a leaf, or the year's undated activities ─────────────── */

const LEAF: Record<SpaceSurface, "paper" | "night" | "stage"> = {
  paper: "stage",
  stage: "paper",
  night: "paper",
};

function Fecha({
  date,
  activities,
  surface,
}: {
  date: string | null;
  activities: number;
  surface: SpaceSurface;
}) {
  const marks = Array.from({ length: Math.min(activities, 24) });
  return (
    <div className="flex h-full items-end gap-4">
      {date ? (
        <>
          <span className="block lg:hidden">
            <DateBlock date={date} size="sm" surface={LEAF[surface]} />
          </span>
          <span className="hidden lg:block">
            <DateBlock date={date} size="md" surface={LEAF[surface]} />
          </span>
        </>
      ) : null}
      {marks.length ? (
        <div className="flex min-w-0 flex-1 flex-wrap content-end gap-1 self-stretch">
          {marks.map((_, i) => (
            <span
              key={i}
              className="block size-3 rounded-mark border border-dotted border-current"
            />
          ))}
        </div>
      ) : date ? null : (
        <EmptyBase />
      )}
    </div>
  );
}
