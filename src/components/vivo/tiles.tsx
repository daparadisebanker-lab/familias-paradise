import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/components/ui/cn";

import "./vivo.css";

/**
 * 12. Night stat tiles for leadership (DESIGN_GUIDE §15): one count per tile, «n de N» in
 * whole numbers, and one figure drawn inside it (a gauge of ticks, bubbles, weekly bars).
 * Never a percentage, a rank or a target. Each figure is decorative: the count and the note
 * say it in words. Server components.
 */

export function StatTiles({
  children,
  cols = 3,
  label,
  className,
}: {
  children: ReactNode;
  cols?: 2 | 3 | 4;
  label: string;
  className?: string;
}) {
  return (
    <ul
      aria-label={label}
      className={cn("fp-v-tiles", className)}
      style={{ "--cols": cols } as CSSProperties}
      data-stat-tiles
    >
      {children}
    </ul>
  );
}

export function StatTile({
  title,
  aside,
  done,
  of,
  unit,
  note,
  figure,
  measure,
  pending,
}: {
  title: string;
  aside?: ReactNode;
  done: number;
  of?: number;
  /** What is counted, after «de N» («estudiantes»). */
  unit?: string;
  note?: ReactNode;
  figure?: ReactNode;
  /** The measure's plain name (`data-measure`); its «n de N» is then `data-measure-value`. */
  measure?: string;
  /** The count does not exist yet: say when it will, instead of a number. */
  pending?: ReactNode;
}) {
  return (
    <li className="fp-v-tile" data-stat-tile data-measure={measure}>
      <h3 className="fp-v-tile-head">
        <span>{title}</span>
        {aside ? (
          <span className="fp-v-pill" data-tone="soft">
            {aside}
          </span>
        ) : null}
      </h3>
      {figure && !pending ? (
        <div className="fp-v-tile-figure" aria-hidden="true">
          {figure}
        </div>
      ) : null}
      {pending ? (
        <p className="fp-v-tile-note" data-pending>
          {pending}
        </p>
      ) : (
        <p className="fp-v-tile-count">
          <span className="fp-v-tile-n" data-measure-value={measure ? "" : undefined}>
            <b>{done}</b>
            {of !== undefined ? ` de ${of}` : null}
          </span>
          {unit ? <span>{unit}</span> : null}
        </p>
      )}
      {note && !pending ? <p className="fp-v-tile-note">{note}</p> : null}
    </li>
  );
}

/** Up to this many units, the gauge draws one tick per unit (thinner as they grow). */
export const GAUGE_MAX_TICKS = 160;

/** A half ring of ticks: one per unit up to GAUGE_MAX_TICKS (then grouped), n filled. */
export function Gauge({ done, of }: { done: number; of: number }) {
  const total = Math.max(of, 1);
  const ticks = Math.min(total, GAUGE_MAX_TICKS);
  // The arc at the ticks' middle is about 250 units long: leave a gap between ticks.
  const width = Math.min(3, +((250 / ticks) * 0.55).toFixed(2));
  const on = Math.round((Math.min(done, total) / total) * ticks);
  const lines = Array.from({ length: ticks }, (_, j) => {
    const a = Math.PI + (Math.PI * (j + 0.5)) / ticks;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { j, x1: c * 70, y1: s * 70, x2: c * 92, y2: s * 92 };
  });
  return (
    <svg
      className="fp-v-gauge"
      viewBox="-100 -100 200 104"
      focusable="false"
      style={{ "--tick": width } as CSSProperties}
    >
      {lines.map((l) => (
        <line
          key={l.j}
          x1={l.x1.toFixed(1)}
          y1={l.y1.toFixed(1)}
          x2={l.x2.toFixed(1)}
          y2={l.y2.toFixed(1)}
          data-on={l.j < on ? "" : undefined}
          style={{ "--j": l.j } as CSSProperties}
        />
      ))}
    </svg>
  );
}

/** Bubbles: one circle per part, its area the count; the largest cream, the rest night-soft. */
export function Bubbles({ parts }: { parts: readonly { label: string; n: number }[] }) {
  const max = Math.max(1, ...parts.map((p) => p.n));
  // Up to three, laid on a gentle diagonal, the largest first (centre left).
  const spots = [
    { x: 38, y: 50 },
    { x: 74, y: 34 },
    { x: 70, y: 78 },
  ];
  return (
    <div className="fp-v-bubbles">
      {parts.slice(0, 3).map((p, i) => {
        const d = Math.max(28, Math.round(Math.sqrt(p.n / max) * 120));
        return (
          <span
            key={p.label}
            className="fp-v-bubble"
            data-tone={i === 0 ? undefined : "soft"}
            style={
              {
                "--x": `${spots[i]!.x}%`,
                "--y": `${spots[i]!.y}%`,
                "--d": `${d}px`,
              } as CSSProperties
            }
          >
            {p.n}
          </span>
        );
      })}
    </div>
  );
}

/** Weekly bars on one scale; the shown week cream with its count on a pill above it. */
export function Bars({
  series,
  shown,
  scale,
}: {
  series: readonly { label: string; n: number }[];
  /** The index of the shown week (usually the last). */
  shown: number;
  /** The scale's top (the largest «de N»). */
  scale: number;
}) {
  const top = Math.max(scale, 1);
  return (
    <ol className="fp-v-bars" style={{ "--n": series.length } as CSSProperties}>
      {series.map((s, j) => (
        <li
          key={s.label}
          data-on={j === shown ? "" : undefined}
          style={{ "--h": Math.min(s.n / top, 1), "--j": j } as CSSProperties}
        >
          {j === shown ? <span>{s.n}</span> : null}
        </li>
      ))}
    </ol>
  );
}
