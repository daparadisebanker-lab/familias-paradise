/**
 * The geometry of the hilo (docs/VISUAL_VISION.md §2): where each knot sits, how the thread
 * runs between knots, where it breaks for a feriado, and when each piece draws. Pure and
 * unit tested (tests/viz/thread.test.ts); YearThread only maps these numbers to pixels.
 */
import { PDP_LABEL, PDP_QUESTIONS } from "@/lib/domain/enums";

import type { AxisWeek, Lane, ThreadKnot } from "./types";
import { formatWeekRun } from "./weeks";

/** Lane order, top to bottom (horizontal) or left to right (vertical). */
export const LANES = PDP_QUESTIONS;

/** Lane position of the centre line (windows without a question): between oficio and carácter. */
export const CENTRE = 1.5;

/** The thread draws in this long; then the por venir tail fades in. Total ≤ 900 ms (§4). */
export const DRAW_MS = 720;
/** Knots, casa marks and the por venir tail fade in over this long (the state-change time). */
export const FADE_MS = 150;

/** Lane position (0…3, or CENTRE for null). */
export function laneIndex(lane: Lane): number {
  return lane === null ? CENTRE : LANES.indexOf(lane);
}

/** Ease-out over [0, 1]: the hand moves fast, then settles. Clamped. */
export function drawEase(p: number): number {
  const c = Math.min(1, Math.max(0, p));
  return 1 - (1 - c) ** 2;
}

/** "Semana 9 · 30 abr" from an axis label "Sem 9 · 30 abr" (screen readers say "Sem" badly). */
export function spokenWeek(week: AxisWeek): string {
  return week.label.replace(/^Sem[\s ]+/, "Semana ");
}

/**
 * The full accessible name of a knot: «Semana 9 · 30 abr · Oficio · Explicó el gráfico…»,
 * «… · Semana difícil · …» for an open knot, and «· Su familia respondió» when there is a
 * casa mark. A window without a question names no lane.
 */
export function knotName(week: AxisWeek, knot: ThreadKnot): string {
  const lane =
    knot.variant === "dificil" ? "Semana difícil" : knot.lane ? PDP_LABEL[knot.lane] : null;
  return [spokenWeek(week), lane, knot.label, knot.reply ? "Su familia respondió" : null]
    .filter(Boolean)
    .join(" · ");
}

/** A point on the thread. x in week columns (week i spans [i, i + 1]); y in lanes (0…3). */
export interface ThreadPoint {
  x: number;
  y: number;
}

/**
 * - `close`: between two knots with no school week missing between them (2 px night).
 * - `gap`: across school weeks with no window, before the first knot or after the last (hairline).
 * - `future`: after today (dotted hairline, never knots).
 */
export type SegmentStyle = "close" | "gap" | "future";

/** One straight piece of the thread, with its moment in the draw. */
export interface ThreadPiece {
  from: ThreadPoint;
  to: ThreadPoint;
  style: SegmentStyle;
  /** When this piece starts drawing (ms after the figure appears). */
  delayMs: number;
  /** How long it takes to draw (ms). */
  durationMs: number;
}

/** A knot with its column, lane position, draw moment and accessible name. */
export interface PlacedKnot extends ThreadKnot {
  /** Column of its week on the axis (0-based). */
  index: number;
  /** Lane position (0…3, or CENTRE). */
  y: number;
  /** The axis week it sits on. */
  axis: AxisWeek;
  /** When the thread reaches it (ms). */
  delayMs: number;
  /** Full accessible name (see `knotName`). */
  name: string;
}

/** Everything a horizontal hilo draws. */
export interface HorizontalThread {
  /** Number of week columns. */
  columns: number;
  /** Column of today, or null. */
  todayIndex: number | null;
  /** Knots on school weeks up to today, one per week, in week order. */
  knots: PlacedKnot[];
  /** The thread: straight pieces, already broken at feriado columns. */
  pieces: ThreadPiece[];
  /** Columns of feriado weeks. */
  holidays: number[];
}

/**
 * Keeps one knot per week (the first given), only on `lectiva` weeks of the axis, in week
 * order. A knot on a feriado or por venir week, or off the axis, is not drawn: the figure
 * never invents a window where the calendar has none.
 */
export function placeKnots(weeks: readonly AxisWeek[], knots: readonly ThreadKnot[]): PlacedKnot[] {
  const index = new Map(weeks.map((w, i) => [w.number, i]));
  const seen = new Set<number>();
  const placed: PlacedKnot[] = [];
  for (const k of knots) {
    const i = index.get(k.week);
    if (i === undefined || seen.has(k.week)) continue;
    const axis = weeks[i]!;
    if (axis.state !== "lectiva") continue;
    seen.add(k.week);
    placed.push({
      ...k,
      index: i,
      y: laneIndex(k.lane),
      axis,
      delayMs: 0,
      name: knotName(axis, k),
    });
  }
  return placed.sort((a, b) => a.index - b.index);
}

/** Column of `today` on the axis (the week itself, or the last week before it), or null. */
export function todayColumn(weeks: readonly AxisWeek[], today: number | null): number | null {
  if (today === null || weeks.length === 0) return null;
  let found: number | null = null;
  weeks.forEach((w, i) => {
    if (w.number <= today) found = i;
  });
  return found;
}

/** The parts of a piece outside the feriado columns (each spans [h, h + 1]). */
export function cutHolidays(
  from: ThreadPoint,
  to: ThreadPoint,
  holidays: readonly number[],
): [ThreadPoint, ThreadPoint][] {
  const yAt = (x: number) =>
    to.x === from.x ? from.y : from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x);
  let spans: [number, number][] = [[from.x, to.x]];
  for (const h of [...holidays].sort((a, b) => a - b)) {
    spans = spans.flatMap(([a, b]): [number, number][] => {
      if (b <= h || a >= h + 1) return [[a, b]];
      const out: [number, number][] = [];
      if (a < h) out.push([a, h]);
      if (b > h + 1) out.push([h + 1, b]);
      return out;
    });
  }
  return spans
    .filter(([a, b]) => b - a > 1e-9)
    .map(([a, b]) => [
      { x: a, y: yAt(a) },
      { x: b, y: yAt(b) },
    ]);
}

/**
 * The horizontal hilo: a hairline from the start of the year to the first knot, knot to knot
 * (2 px where no school week is missing between them, a hairline across gaps), a hairline
 * from the last knot to today, then a dotted tail to the end of the year. Every piece is cut
 * at feriado columns. The draw runs left to right in `DRAW_MS` with an ease-out, each knot
 * appearing as the line reaches it; the por venir tail fades in after.
 */
export function layoutThread(
  weeks: readonly AxisWeek[],
  knotsIn: readonly ThreadKnot[],
  today: number | null,
): HorizontalThread {
  const columns = weeks.length;
  const holidays = weeks.flatMap((w, i) => (w.state === "feriado" ? [i] : []));
  const todayIndex = todayColumn(weeks, today);
  const knots = placeKnots(weeks, knotsIn).filter(
    (k) => todayIndex === null || k.index <= todayIndex,
  );
  if (columns === 0) return { columns, todayIndex, knots, pieces: [], holidays };

  const centre = (i: number) => i + 0.5;
  const lectivaBetween = (a: number, b: number) =>
    weeks.some((w, i) => w.state === "lectiva" && centre(i) > a && centre(i) < b);

  // The solid thread: start → knots → today (or the end of the year).
  const raw: { from: ThreadPoint; to: ThreadPoint; style: SegmentStyle }[] = [];
  const first = knots[0];
  const last = knots.at(-1);
  if (!first) {
    const endX = todayIndex !== null ? centre(todayIndex) : columns;
    raw.push({ from: { x: 0, y: CENTRE }, to: { x: endX, y: CENTRE }, style: "gap" });
  } else {
    if (first.index > 0 || lectivaBetween(0, centre(first.index)))
      raw.push({
        from: { x: 0, y: CENTRE },
        to: { x: centre(first.index), y: first.y },
        style: "gap",
      });
    for (let k = 1; k < knots.length; k++) {
      const a = knots[k - 1]!;
      const b = knots[k]!;
      const from = { x: centre(a.index), y: a.y };
      const to = { x: centre(b.index), y: b.y };
      raw.push({ from, to, style: lectivaBetween(from.x, to.x) ? "gap" : "close" });
    }
    const endIndex = todayIndex ?? columns - 1;
    if (last && endIndex > last.index) {
      const endX = todayIndex !== null ? centre(todayIndex) : columns;
      raw.push({
        from: { x: centre(last.index), y: last.y },
        to: { x: endX, y: CENTRE },
        style: "gap",
      });
    }
  }
  const solidEnd = raw.at(-1)?.to.x ?? 0;

  // Por venir: from today to the end of the year, settling on the centre line first.
  const future: { from: ThreadPoint; to: ThreadPoint }[] = [];
  if (todayIndex !== null && todayIndex < columns - 1) {
    const atToday = knots.find((k) => k.index === todayIndex);
    const start = { x: centre(todayIndex), y: atToday ? atToday.y : CENTRE };
    if (start.y !== CENTRE) {
      const bend = { x: centre(todayIndex + 1), y: CENTRE };
      future.push({ from: start, to: bend });
      future.push({ from: bend, to: { x: columns, y: CENTRE } });
    } else future.push({ from: start, to: { x: columns, y: CENTRE } });
  }

  const at = (x: number) => Math.round(drawEase(solidEnd > 0 ? x / solidEnd : 1) * DRAW_MS);
  const pieces: ThreadPiece[] = [];
  for (const r of raw)
    for (const [from, to] of cutHolidays(r.from, r.to, holidays))
      pieces.push({
        from,
        to,
        style: r.style,
        delayMs: at(from.x),
        durationMs: at(to.x) - at(from.x),
      });
  for (const f of future)
    for (const [from, to] of cutHolidays(f.from, f.to, holidays))
      pieces.push({ from, to, style: "future", delayMs: DRAW_MS, durationMs: FADE_MS });

  for (const k of knots) k.delayMs = at(centre(k.index));
  return { columns, todayIndex, knots, pieces, holidays };
}

// ── The vertical hilo (phones): one knot per row ─────────────────────────────────────────

/** A knot row: the knot on its lane, the thread entering above it and leaving below it. */
export interface VerticalKnotRow {
  kind: "knot";
  knot: PlacedKnot;
  /** Style of the thread above the knot (null: the thread starts here). */
  above: SegmentStyle | null;
  /** Style of the thread below the knot (null: the thread ends here). */
  below: SegmentStyle | null;
  delayMs: number;
  durationMs: number;
}

/** A band between rows where the thread moves from one lane to the next. */
export interface VerticalLink {
  kind: "link";
  /** Lane position at the top of the band. */
  from: number;
  /** Lane position at the bottom of the band. */
  to: number;
  style: SegmentStyle;
  /** School weeks without a window that this band stands for ("Sem 6 y 7 · sin Momento"). */
  gaps: number[];
  /** Feriado weeks inside the band: the line breaks and the band says so. */
  holidays: AxisWeek[];
  /** The notes the band shows, in reading order. */
  notes: string[];
  delayMs: number;
  durationMs: number;
}

/** The Hoy rule. */
export interface VerticalToday {
  kind: "today";
  week: AxisWeek;
  /** Lane position where the thread meets today. */
  lane: number;
  note: string;
  delayMs: number;
  durationMs: number;
}

/** The dotted tail of the weeks to come. */
export interface VerticalFuture {
  kind: "future";
  /** School weeks still to come (feriados not counted). */
  weeks: number;
  note: string;
  delayMs: number;
  durationMs: number;
}

export type VerticalItem = VerticalKnotRow | VerticalLink | VerticalToday | VerticalFuture;

function linkNotes(gaps: number[], holidays: AxisWeek[]): string[] {
  const notes: string[] = [];
  if (gaps.length) notes.push(`${formatWeekRun(gaps)} · sin Momento`);
  for (const h of holidays) notes.push(`${formatWeekRun([h.number])} · ${h.note ?? "Feriado"}`);
  return notes;
}

/**
 * The vertical hilo as a sequence of rows and bands, oldest first (or newest first, the
 * order of the family's list). Each knot is a row; between rows a band carries the thread
 * from lane to lane and says which school weeks had no window and which were feriados; then
 * the Hoy rule and the por venir tail. Draw moments run top to bottom in `DRAW_MS`.
 */
export function verticalThread(
  weeks: readonly AxisWeek[],
  knotsIn: readonly ThreadKnot[],
  today: number | null,
  order: "oldest-first" | "newest-first" = "oldest-first",
): VerticalItem[] {
  const todayIndex = todayColumn(weeks, today);
  const knots = placeKnots(weeks, knotsIn).filter(
    (k) => todayIndex === null || k.index <= todayIndex,
  );
  const lastIndex = todayIndex ?? weeks.length - 1;
  const between = (a: number, b: number) => {
    const slice = weeks.slice(a + 1, b);
    return {
      gaps: slice.filter((w) => w.state === "lectiva").map((w) => w.number),
      holidays: slice.filter((w) => w.state === "feriado"),
    };
  };
  const link = (
    from: number,
    to: number,
    style: SegmentStyle,
    a: number,
    b: number,
  ): VerticalLink => {
    const { gaps, holidays } = between(a, b);
    return {
      kind: "link",
      from,
      to,
      style,
      gaps,
      holidays,
      notes: linkNotes(gaps, holidays),
      delayMs: 0,
      durationMs: 0,
    };
  };

  const items: VerticalItem[] = [];
  const first = knots[0];
  if (weeks.length > 0) {
    // Before the first knot (or the whole year so far, when there is none).
    const leadEnd = first ? first.index : todayIndex !== null ? todayIndex : weeks.length;
    if (leadEnd > 0) items.push(link(CENTRE, first ? first.y : CENTRE, "gap", -1, leadEnd));
  }
  knots.forEach((k, n) => {
    items.push({ kind: "knot", knot: k, above: null, below: null, delayMs: 0, durationMs: 0 });
    const next = knots[n + 1];
    if (next) {
      const l = link(k.y, next.y, "close", k.index, next.index);
      if (l.gaps.length) l.style = "gap";
      items.push(l);
    } else if (lastIndex > k.index) {
      // After the last knot, up to today: today itself is not a gap (its window may come).
      const l = link(k.y, CENTRE, "gap", k.index, lastIndex + (todayIndex === null ? 1 : 0));
      items.push(l);
    }
  });
  if (todayIndex !== null) {
    const week = weeks[todayIndex]!;
    const atToday = knots.find((k) => k.index === todayIndex);
    items.push({
      kind: "today",
      week,
      lane: atToday ? atToday.y : CENTRE,
      note: `Hoy · ${formatWeekRun([week.number])}`,
      delayMs: 0,
      durationMs: 0,
    });
    const rest = weeks.slice(todayIndex + 1).filter((w) => w.state !== "feriado").length;
    if (rest > 0)
      items.push({
        kind: "future",
        weeks: rest,
        note: rest === 1 ? "Una semana por venir" : `${rest} semanas por venir`,
        delayMs: 0,
        durationMs: 0,
      });
  }

  // Thread styles above and below each knot come from the bands around it.
  items.forEach((it, i) => {
    if (it.kind !== "knot") return;
    const prev = items[i - 1];
    const next = items[i + 1];
    it.above = prev?.kind === "link" ? prev.style : null;
    it.below = next?.kind === "link" ? next.style : null;
  });

  const ordered =
    order === "newest-first"
      ? items.reverse().map((it): VerticalItem => {
          if (it.kind === "link") return { ...it, from: it.to, to: it.from };
          if (it.kind === "knot") return { ...it, above: it.below, below: it.above };
          return it;
        })
      : items;

  // Draw moments, top to bottom; the por venir tail fades in at the end.
  const drawn = ordered.filter((it) => it.kind !== "future");
  const slot = (k: number) => Math.round(drawEase(drawn.length ? k / drawn.length : 1) * DRAW_MS);
  let k = 0;
  for (const it of ordered) {
    if (it.kind === "future") {
      it.delayMs = DRAW_MS;
      it.durationMs = FADE_MS;
      continue;
    }
    it.delayMs = slot(k);
    it.durationMs = slot(k + 1) - slot(k);
    if (it.kind === "knot") it.knot.delayMs = it.delayMs + Math.round(it.durationMs / 2);
    k++;
  }
  return ordered;
}
