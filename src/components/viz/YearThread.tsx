import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { PDP_LABEL, type PdpQuestion } from "@/lib/domain/enums";
import { numberWord } from "@/lib/format";
import {
  CENTRE,
  cutHolidays,
  LANES,
  layoutThread,
  verticalThread,
  type AxisWeek,
  type PlacedKnot,
  type SegmentStyle,
  type ThreadKnot,
  type ThreadPiece,
  type VerticalItem,
} from "@/lib/viz";

import { cn } from "../ui/cn";
import { CasaMark, Knot } from "./marks";

/** Props of `YearThread`, the hilo: one student's year as a drawn thread. */
export interface YearThreadProps {
  /** The school weeks of the year, in order (build with `weekAxis(weekRows, today)`). */
  weeks: AxisWeek[];
  /** Delivered windows as knots (build with `threadKnots(items, { href, replied })`). */
  knots: ThreadKnot[];
  /** Week number of today: the Hoy mark; later weeks are por venir. Null when the year is over. */
  today: number | null;
  /**
   * `auto` (default): vertical when the thread's own container is under 600 px wide,
   * horizontal from 600 px (CSS container query; both forms are rendered, one is hidden).
   * Ignored by `size="mini"`, which is always a horizontal strip.
   */
  orientation?: "auto" | "horizontal" | "vertical";
  /**
   * `full` (default): lanes named, knots as 44 px links, month ticks; vertical rows also show
   * each knot's label, so on a phone the thread is the list of windows. `mini`: the year at a
   * glance, no labels but Hoy, knots never links; give `href` to make the whole strip one link.
   */
  size?: "full" | "mini";
  /** A question lane to bring forward (the `?pregunta=` filter): other knots are dimmed. */
  highlight?: PdpQuestion | null;
  /** Vertical rows: oldest first (default, the thread draws down the year) or newest first. */
  order?: "oldest-first" | "newest-first";
  /** Draw the thread once on load (default true). Reduced motion always shows it drawn. */
  animate?: boolean;
  /**
   * Show the «Casa» lane: its label and the family-reply marks (default true). Pass false where
   * the viewer cannot read replies (the student's own screens), so the figure does not name a
   * lane that is always empty for them.
   */
  casa?: boolean;
  /** Mini only: the strip links here ("/hilo/…"), named by `label`. */
  href?: string;
  /**
   * Accessible name of the thread ("Momentos de Valentina en 2027"). For a linked mini it is
   * the link's name ("Ver el hilo de Valentina").
   */
  label: string;
  className?: string;
}

// Geometry in px. Lanes are 24 px apart in the full thread, 6 px in the mini.
const FULL = { top: 24, gap: 24, lanes: 96, casa: 28, ticks: 24, knot: 12, casaMark: 8 };
const MINI = { top: 16, gap: 6, lanes: 24, casa: 16, ticks: 0, knot: 6, casaMark: 5 };
type Geo = { [K in keyof typeof FULL]: number };
/** Without the casa lane the band under the lanes goes; the rest of the geometry stays. */
const geometry = (mini: boolean, casa: boolean): Geo => {
  const g = mini ? MINI : FULL;
  return casa ? g : { ...g, casa: 0 };
};
const laneY = (g: Geo, lane: number) => g.top + g.gap / 2 + lane * g.gap;
const casaY = (g: Geo) => g.top + g.lanes + g.casa / 2;
const height = (g: Geo) => g.top + g.lanes + g.casa + g.ticks;

// The vertical gutter: four lanes 16 px apart, the casa column after them.
const V = { gutter: 84, first: 8, gap: 16, casa: 74, knotY: 20, head: 96 };
const laneX = (lane: number) => V.first + lane * V.gap;

const pct = (x: number, cols: number) => `${((x / cols) * 100).toFixed(3)}%`;
/** 1 px lines sit on half pixels so they stay crisp. */
const crisp = (v: number, width: number) => (width % 2 === 1 ? v + 0.5 : v);

function strokeOf(style: SegmentStyle, mini: boolean) {
  if (style === "close")
    return { className: "stroke-night", strokeWidth: mini ? 1.5 : 2, dash: undefined };
  if (style === "gap") return { className: "stroke-muted", strokeWidth: 1, dash: undefined };
  return { className: "stroke-muted", strokeWidth: 1, dash: mini ? "1 2" : "2 3" };
}

function timing(d: number, t?: number): CSSProperties {
  return { "--d": `${d}ms`, ...(t !== undefined ? { "--t": `${t}ms` } : {}) } as CSSProperties;
}

function laneName(k: PlacedKnot) {
  if (k.variant === "dificil") return "Semana difícil";
  return k.lane ? PDP_LABEL[k.lane] : null;
}

/** The thread's pieces as SVG lines, x in % of the plot, y in px. */
function Pieces({
  pieces,
  cols,
  g,
  mini,
}: {
  pieces: ThreadPiece[];
  cols: number;
  g: Geo;
  mini: boolean;
}) {
  return pieces.map((p, i) => {
    const s = strokeOf(p.style, mini);
    const y1 = laneY(g, p.from.y);
    const y2 = laneY(g, p.to.y);
    const flat = y1 === y2;
    const future = p.style === "future";
    return (
      <line
        key={i}
        x1={pct(p.from.x, cols)}
        x2={pct(p.to.x, cols)}
        y1={flat ? crisp(y1, s.strokeWidth) : y1}
        y2={flat ? crisp(y2, s.strokeWidth) : y2}
        className={cn(s.className, future ? "fp-appear" : "fp-draw")}
        strokeWidth={s.strokeWidth}
        strokeDasharray={s.dash}
        pathLength={future ? undefined : 1}
        style={future ? timing(p.delayMs) : timing(p.delayMs, p.durationMs)}
      />
    );
  });
}

function Horizontal({
  weeks,
  knots: knotsIn,
  today,
  highlight,
  mini,
  casa,
  label,
}: {
  weeks: AxisWeek[];
  knots: ThreadKnot[];
  today: number | null;
  highlight: PdpQuestion | null;
  mini: boolean;
  casa: boolean;
  label: string;
}) {
  const g = geometry(mini, casa);
  const t = layoutThread(weeks, knotsIn, today);
  const cols = Math.max(1, t.columns);
  const anyLink = !mini && t.knots.some((k) => k.href);
  const hl = highlight ? LANES.indexOf(highlight) : -1;
  const ky = (k: PlacedKnot) => laneY(g, k.y) - g.top;
  const cy = casaY(g) - g.top;
  const band = g.lanes + g.casa;

  const plot = (
    <div
      className="fp-th-plot"
      style={{ "--h": `${height(g)}px`, "--cols": cols } as CSSProperties}
    >
      <svg className="fp-th-svg" aria-hidden="true" focusable="false">
        {!mini
          ? LANES.map((_, l) =>
              cutHolidays({ x: 0, y: l }, { x: cols, y: l }, t.holidays).map(([a, b], j) => (
                <line
                  key={`${l}-${j}`}
                  x1={pct(a.x, cols)}
                  x2={pct(b.x, cols)}
                  y1={crisp(laneY(g, l), 1)}
                  y2={crisp(laneY(g, l), 1)}
                  className={l === hl ? "stroke-muted" : "stroke-line"}
                  strokeWidth={1}
                />
              )),
            )
          : null}
        <Pieces pieces={t.pieces} cols={cols} g={g} mini={mini} />
      </svg>

      {!mini
        ? t.holidays.map((h) => (
            <div
              key={h}
              aria-hidden="true"
              className="fp-th-x fp-th-feriado"
              style={{ "--i": h, "--top": `${g.top}px`, "--band": `${g.lanes}px` } as CSSProperties}
            >
              <span>Feriado</span>
            </div>
          ))
        : null}

      {t.todayIndex !== null ? (
        <div
          aria-hidden="true"
          className="fp-th-x fp-th-hoy"
          style={{ "--i": t.todayIndex, "--below": `${g.ticks}px` } as CSSProperties}
        >
          <span
            className="fp-th-flag"
            data-edge={
              t.todayIndex < 2 ? "start" : t.todayIndex > t.columns - 3 ? "end" : undefined
            }
          >
            Hoy
          </span>
        </div>
      ) : null}

      <ol className="fp-th-knots" aria-label={label} aria-hidden={mini ? true : undefined}>
        {t.knots.map((k) => {
          const dim = hl >= 0 && k.y !== hl;
          const style = {
            "--i": k.index,
            "--top": `${g.top}px`,
            "--band": `${band}px`,
            "--ky": `${ky(k)}px`,
            "--cy": `${cy}px`,
            "--ty": `${ky(k) + g.knot / 2 + 1}px`,
            "--th": `${Math.max(0, cy - g.casaMark / 2 - 1 - (ky(k) + g.knot / 2 + 1))}px`,
            "--d": `${k.delayMs}ms`,
          } as CSSProperties;
          const inner: ReactNode = (
            <>
              {casa && k.reply ? <span aria-hidden="true" className="fp-th-tie" /> : null}
              <Knot variant={k.variant} dim={dim} />
              {casa && k.reply ? <CasaMark /> : null}
            </>
          );
          return (
            <li key={k.week} className="fp-th-x fp-th-slot fp-appear" style={style}>
              {k.href && !mini ? (
                <Link href={k.href} prefetch={false} aria-label={k.name} className="fp-th-col">
                  {inner}
                </Link>
              ) : (
                <span className="fp-th-col">
                  {inner}
                  {mini ? null : <span className="sr-only">{k.name}</span>}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {!mini
        ? weeks.map((w, i) =>
            w.tick ? (
              <div
                key={w.number}
                aria-hidden="true"
                className="fp-th-x fp-th-tick"
                style={{ "--i": i } as CSSProperties}
              >
                {w.tick}
              </div>
            ) : null,
          )
        : null}
    </div>
  );

  return (
    <div className="fp-th">
      <div
        className="fp-th-frame"
        tabIndex={!mini && !anyLink ? 0 : undefined}
        role={!mini && !anyLink ? "group" : undefined}
        aria-label={!mini && !anyLink ? label : undefined}
      >
        <div className="fp-th-grid" style={{ "--cols": cols } as CSSProperties}>
          {!mini ? (
            <div className="fp-th-gutter" aria-hidden="true">
              <div className="relative" style={{ height: `${height(g)}px` }}>
                {LANES.map((q, l) => (
                  <span
                    key={q}
                    className="fp-th-lane"
                    data-on={l === hl || undefined}
                    style={{ "--y": `${laneY(g, l)}px` } as CSSProperties}
                  >
                    {PDP_LABEL[q]}
                  </span>
                ))}
                {casa ? (
                  <span className="fp-th-lane" style={{ "--y": `${casaY(g)}px` } as CSSProperties}>
                    Casa
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
          {plot}
        </div>
      </div>
    </div>
  );
}

/** One gutter cell of the vertical thread: the four lane guides and the given lines. */
function Gutter({ children, ticks = true }: { children?: ReactNode; ticks?: boolean }) {
  return (
    <span className="fp-tv-gutter" aria-hidden="true">
      <svg focusable="false">
        {ticks
          ? LANES.map((_, l) => (
              <line
                key={l}
                x1={laneX(l) + 0.5}
                x2={laneX(l) + 0.5}
                y1="0"
                y2="100%"
                className="stroke-line"
                strokeWidth={1}
              />
            ))
          : null}
        {children}
      </svg>
    </span>
  );
}

/** A vertical piece of thread, from (lane a, y1) to (lane b, y2); y as "0", "50%" or px. */
function VLine({
  a,
  b,
  y1,
  y2,
  style,
  d,
  t,
}: {
  a: number;
  b: number;
  y1: string | number;
  y2: string | number;
  style: SegmentStyle;
  d: number;
  t: number;
}) {
  const s = strokeOf(style, false);
  const future = style === "future";
  const x1 = a === b ? crisp(laneX(a), s.strokeWidth) : laneX(a);
  const x2 = a === b ? crisp(laneX(b), s.strokeWidth) : laneX(b);
  return (
    <line
      x1={x1}
      x2={x2}
      y1={y1}
      y2={y2}
      className={cn(s.className, future ? "fp-appear" : "fp-draw")}
      strokeWidth={s.strokeWidth}
      strokeDasharray={s.dash}
      pathLength={future ? undefined : 1}
      style={timing(d, future ? undefined : t)}
    />
  );
}

function VerticalRow({
  item,
  hl,
  casa,
}: {
  item: Extract<VerticalItem, { kind: "knot" }>;
  hl: number;
  casa: boolean;
}) {
  const k = item.knot;
  const reply = casa && k.reply;
  const half = Math.round(item.durationMs / 2);
  const lane = laneName(k);
  const dim = hl >= 0 && k.y !== hl;
  const body = (
    <>
      <Gutter>
        {item.above ? (
          <VLine a={k.y} b={k.y} y1={0} y2={V.knotY} style={item.above} d={item.delayMs} t={half} />
        ) : null}
        {item.below ? (
          <VLine
            a={k.y}
            b={k.y}
            y1={V.knotY}
            y2="100%"
            style={item.below}
            d={item.delayMs + half}
            t={half}
          />
        ) : null}
        {reply ? (
          <line
            x1={laneX(k.y) + FULL.knot / 2 + 2}
            x2={V.casa - 6}
            y1={V.knotY + 0.5}
            y2={V.knotY + 0.5}
            className="fp-appear stroke-muted"
            strokeWidth={1}
            style={timing(k.delayMs)}
          />
        ) : null}
      </Gutter>
      <span className="fp-tv-text">
        <span className="font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase">
          {k.axis.label}
          {lane ? ` · ${lane}` : null}
          {reply ? <span className="sr-only"> · Su familia respondió</span> : null}
        </span>
        <span className="font-voice text-20 leading-[1.2] font-semibold">{k.label}</span>
      </span>
    </>
  );
  // The marks sit over the gutter's lines: positioned in the row, after the svg.
  const marks = (
    <>
      <span
        aria-hidden="true"
        className="fp-tv-mark fp-appear"
        style={
          {
            "--x": `${laneX(k.y)}px`,
            "--ky": `${V.knotY}px`,
            "--d": `${k.delayMs}ms`,
          } as CSSProperties
        }
      >
        <Knot variant={k.variant} dim={dim} />
      </span>
      {reply ? (
        <span
          aria-hidden="true"
          className="fp-tv-mark fp-appear"
          style={
            {
              "--x": `${V.casa}px`,
              "--ky": `${V.knotY}px`,
              "--d": `${k.delayMs}ms`,
            } as CSSProperties
          }
        >
          <CasaMark />
        </span>
      ) : null}
    </>
  );
  return (
    <li className="relative">
      {k.href ? (
        <Link href={k.href} prefetch={false} className="fp-tv-item fp-tv-row relative">
          {body}
          {marks}
        </Link>
      ) : (
        <div className="fp-tv-item fp-tv-row relative">
          {body}
          {marks}
        </div>
      )}
    </li>
  );
}

function Vertical({
  weeks,
  knots,
  today,
  highlight,
  order,
  casa,
  label,
}: {
  weeks: AxisWeek[];
  knots: ThreadKnot[];
  today: number | null;
  highlight: PdpQuestion | null;
  order: "oldest-first" | "newest-first";
  casa: boolean;
  label: string;
}) {
  const items = verticalThread(weeks, knots, today, order);
  const hl = highlight ? LANES.indexOf(highlight) : -1;
  const newest = order === "newest-first";
  return (
    <div
      className="fp-tv"
      style={{ "--g": `${V.gutter}px`, "--head": `${V.head}px` } as CSSProperties}
    >
      <div className="fp-tv-head" aria-hidden="true">
        <div className="fp-tv-heads">
          {LANES.map((q, l) => (
            <span
              key={q}
              data-on={l === hl || undefined}
              style={{ "--x": `${laneX(l) + 0.5}px` } as CSSProperties}
            >
              {PDP_LABEL[q]}
            </span>
          ))}
          {casa ? <span style={{ "--x": `${V.casa}px` } as CSSProperties}>Casa</span> : null}
        </div>
      </div>
      <ol className="fp-tv-list" aria-label={label}>
        {items.map((it, i) => {
          if (it.kind === "knot")
            return <VerticalRow key={`k${it.knot.week}`} item={it} hl={hl} casa={casa} />;
          if (it.kind === "link") {
            const breaks = it.holidays.length > 0;
            const xAt = (f: number) => it.from + (it.to - it.from) * f;
            const parts: [number, number][] = breaks
              ? [
                  [0, 0.36],
                  [0.64, 1],
                ]
              : [[0, 1]];
            return (
              <li key={`l${i}`} className="fp-tv-item fp-tv-band">
                <Gutter>
                  {parts.map(([f1, f2], j) => (
                    <VLine
                      key={j}
                      a={xAt(f1)}
                      b={xAt(f2)}
                      y1={`${f1 * 100}%`}
                      y2={`${f2 * 100}%`}
                      style={it.style}
                      d={it.delayMs + Math.round(it.durationMs * f1)}
                      t={Math.round(it.durationMs * (f2 - f1))}
                    />
                  ))}
                </Gutter>
                <span className="fp-tv-notes">
                  {it.notes.map((n) => (
                    <span
                      key={n}
                      className="font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase"
                    >
                      {n}
                    </span>
                  ))}
                </span>
              </li>
            );
          }
          if (it.kind === "today")
            return (
              <li key="hoy" className="fp-tv-item min-h-[32px]">
                <Gutter>
                  <VLine
                    a={newest ? CENTRE : it.lane}
                    b={newest ? it.lane : CENTRE}
                    y1={newest ? "50%" : 0}
                    y2={newest ? "100%" : "50%"}
                    style="gap"
                    d={it.delayMs}
                    t={it.durationMs}
                  />
                  <line
                    x1="0"
                    x2={V.gutter}
                    y1="50%"
                    y2="50%"
                    className="stroke-night"
                    strokeWidth={1}
                  />
                </Gutter>
                <span className="flex items-center font-mono text-11 leading-[16px] font-medium tracking-[0.06em] text-night uppercase">
                  {it.note}
                </span>
              </li>
            );
          return (
            <li key="futuro" className="fp-tv-item fp-tv-band min-h-[48px]">
              <Gutter>
                <VLine a={CENTRE} b={CENTRE} y1={0} y2="100%" style="future" d={it.delayMs} t={0} />
              </Gutter>
              <span className="fp-tv-notes">
                <span className="font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase">
                  {it.note}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** "Once Momentos hasta la semana 13 de 40. Su familia respondió a tres." */
function summary(weeks: AxisWeek[], knots: ThreadKnot[], today: number | null, casa: boolean) {
  const placed = layoutThread(weeks, knots, today).knots;
  const n = placed.length;
  const replies = casa ? placed.filter((k) => k.reply).length : 0;
  const last = weeks.at(-1)?.number ?? 0;
  const count = `${numberWord(n, true, "m")} ${n === 1 ? "Momento" : "Momentos"}`;
  const until = today !== null ? ` hasta la semana ${today} de ${last}` : " en el año";
  const reply =
    replies > 0 ? ` Su familia respondió a ${replies === 1 ? "uno" : numberWord(replies)}.` : "";
  return `${count}${until}.${reply}`;
}

/**
 * The hilo (VISUAL_VISION §2): one student's school year as a thread. Each delivered window
 * is a knot on the lane of its question; open knots for «semana difícil»; casa marks for
 * family replies; a hairline across weeks without a window; a break at feriados; a dotted
 * tail for the weeks to come; the Hoy mark. Draws once on load (CSS only, ≤ 900 ms).
 *
 * Needs a definite width (a block, or a grid track `minmax(0, 1fr)`): it measures its own
 * container to choose orientation. Horizontal fits without scrolling from 736 px
 * (96 px of lane names + 40 weeks × 16 px); narrower, it scrolls inside its own frame.
 * Server component; no client JavaScript.
 */
export function YearThread({
  weeks,
  knots,
  today,
  orientation = "auto",
  size = "full",
  highlight = null,
  order = "oldest-first",
  animate = true,
  casa = true,
  href,
  label,
  className,
}: YearThreadProps) {
  const mini = size === "mini";
  const o = mini ? "horizontal" : orientation;
  // The mini's knots size themselves from the strip's width per week (globals.css, «Mini»):
  // that rule reads --cols on this root, which is also the query container it measures.
  const style = mini ? ({ "--cols": Math.max(1, weeks.length) } as CSSProperties) : undefined;
  const root = (
    <div
      className={cn("fp-thread", className)}
      style={style}
      data-size={size}
      data-orientation={o}
      data-draw={animate || undefined}
    >
      {o !== "vertical" ? (
        <Horizontal
          weeks={weeks}
          knots={knots}
          today={today}
          highlight={highlight}
          mini={mini}
          casa={casa}
          label={label}
        />
      ) : null}
      {o !== "horizontal" ? (
        <Vertical
          weeks={weeks}
          knots={knots}
          today={today}
          highlight={highlight}
          order={order}
          casa={casa}
          label={label}
        />
      ) : null}
      {mini ? (
        <span className="sr-only">
          {href ? `${label}. ` : null}
          {summary(weeks, knots, today, casa)}
        </span>
      ) : null}
    </div>
  );
  if (mini && href)
    return (
      <Link href={href} prefetch={false} className="fp-th-link">
        {root}
      </Link>
    );
  return root;
}
