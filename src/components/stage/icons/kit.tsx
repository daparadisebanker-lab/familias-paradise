import type { ReactNode } from "react";

/**
 * The drawing kit of the stage icons (DESIGN_GUIDE §13, «Íconos»). Every icon is drawn once,
 * on one 24-unit grid with a 3-unit margin (live area 3–21), from the same few marks the rest
 * of the product draws: the knot (a square: one Momento), the thread, the window cross, the
 * casa (a family reply), the stage mark's stepped corner. The kit gives each stage its
 * inflection of those marks, so one drawing becomes three related icons:
 *
 * - Early Years: rounder and fuller. Round caps and joins, soft corners, masses filled, the
 *   knot a pebble. The heaviest line.
 * - Global Primary: constructed. Square caps, mitred joins, square corners; masses are
 *   modules; the knot is the stage mark itself (a square with its lower-right step).
 * - Global Secondary: linear and precise. Butt caps, mitred joins, the finest line; masses
 *   stay open; the knot is a small, exact square.
 *
 * Paint is always currentColor (never a stage colour), so an icon is night on light surfaces
 * and cream on night. Knock-outs are geometry (one even-odd path), never a guessed background
 * colour and never an SVG mask: a mask needs an id, and a server-rendered icon can be sent
 * twice with the same id (React dedupes an element passed to two places); if the first copy
 * sits in a hidden subtree, every copy loses its mask. Even-odd paths have nothing to share.
 */

/**
 * `host`: the neutral inflection for host chrome (the staff navigation, the bar), which
 * belongs to no stage. It is built like Global Secondary (open masses, the exact square
 * knot) with a firmer line and square caps, between Global Primary and Global Secondary.
 */
export type InflectionKey = "ey" | "gp" | "gs" | "host";

/** Rendered stroke in px at 20 px and at 48 px; linear in between, clamped outside. */
const STROKE_PX: Record<InflectionKey, [number, number]> = {
  ey: [2.25, 3.5],
  gp: [2, 3],
  gs: [1.5, 2],
  host: [1.75, 2.5],
};

export function strokeFor(inflection: InflectionKey, size: number): number {
  const [a, b] = STROKE_PX[inflection];
  const t = Math.min(1, Math.max(0, (size - 20) / 28));
  const px = a + (b - a) * t;
  // In grid units: the icon is drawn on 24 units and shown at `size` px.
  return (px * 24) / size;
}

/** A paint: currentColor unless a drawing needs otherwise. */
type Paint = string;

export interface Kit {
  inflection: InflectionKey;
  /** Stroke width in grid units for this size. */
  sw: number;
  ey: boolean;
  gp: boolean;
  gs: boolean;
  /** A stroked path. `fill` fills it with the paint instead of stroking. */
  path(d: string, o?: { fill?: boolean; w?: number; dash?: string; paint?: Paint }): ReactNode;
  /** A rectangle: stroked, or filled when `fill`. Corners follow the inflection. */
  rect(
    x: number,
    y: number,
    w: number,
    h: number,
    o?: { fill?: boolean; r?: number; paint?: Paint },
  ): ReactNode;
  /** The knot: one Momento. Pebble (EY), stage mark (GP), exact square (GS). Filled. */
  knot(cx: number, cy: number, s: number, o?: { paint?: Paint }): ReactNode;
  /** An open knot: outline only. */
  openKnot(cx: number, cy: number, s: number, o?: { paint?: Paint }): ReactNode;
  /** The casa (a family's reply): a house on a base line at `base`, `w` wide. */
  casa(cx: number, base: number, w: number, o?: { fill?: boolean; paint?: Paint }): ReactNode;
  /** A small round or square point. */
  dot(cx: number, cy: number, r: number, o?: { paint?: Paint }): ReactNode;
  /**
   * Fill the outline `body` with the outlines `holes` cut out of it (one even-odd path). Holes
   * must lie inside the body and must not overlap one another. Build them with the shape
   * helpers below (`rectD`, `plusD`, `lineD`).
   */
  cutout(body: string, ...holes: string[]): ReactNode;
}

const n = (v: number) => Math.round(v * 1000) / 1000;

/** A rectangle outline, with corner radius `r` (0: square). */
export function rectD(x: number, y: number, w: number, h: number, r = 0): string {
  if (r <= 0) return `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`;
  const q = Math.min(r, w / 2, h / 2);
  return (
    `M${n(x + q)} ${n(y)}H${n(x + w - q)}A${n(q)} ${n(q)} 0 0 1 ${n(x + w)} ${n(y + q)}` +
    `V${n(y + h - q)}A${n(q)} ${n(q)} 0 0 1 ${n(x + w - q)} ${n(y + h)}` +
    `H${n(x + q)}A${n(q)} ${n(q)} 0 0 1 ${n(x)} ${n(y + h - q)}V${n(y + q)}` +
    `A${n(q)} ${n(q)} 0 0 1 ${n(x + q)} ${n(y)}Z`
  );
}

/**
 * The window cross as one outline: a vertical bar at `cx` and a horizontal bar at `cy`, each
 * `w` wide, running across the box x0–x1, y0–y1 (edge to edge of the body it is cut from).
 */
export function plusD(
  cx: number,
  cy: number,
  w: number,
  box: [number, number, number, number],
): string {
  const [x0, y0, x1, y1] = box;
  const a = w / 2;
  const pts: [number, number][] = [
    [cx - a, y0],
    [cx + a, y0],
    [cx + a, cy - a],
    [x1, cy - a],
    [x1, cy + a],
    [cx + a, cy + a],
    [cx + a, y1],
    [cx - a, y1],
    [cx - a, cy + a],
    [x0, cy + a],
    [x0, cy - a],
    [cx - a, cy - a],
  ];
  return `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
}

/**
 * A polyline of width `w` as one outline, with mitred joins and butt ends: what a stroke
 * would paint, so it can be cut out of a mass.
 */
export function lineD(points: [number, number][], w: number): string {
  const a = w / 2;
  const segs = points.slice(1).map((p, i) => {
    const q = points[i]!;
    const dx = p[0] - q[0];
    const dy = p[1] - q[1];
    const len = Math.hypot(dx, dy);
    return { q, p, nx: -dy / len, ny: dx / len };
  });
  const side = (sign: 1 | -1) => {
    const out: [number, number][] = [];
    segs.forEach((s, i) => {
      const off = (pt: [number, number], seg: typeof s): [number, number] => [
        pt[0] + sign * a * seg.nx,
        pt[1] + sign * a * seg.ny,
      ];
      if (i === 0) out.push(off(s.q, s));
      if (i === segs.length - 1) {
        out.push(off(s.p, s));
        return;
      }
      // Mitre: where this segment's offset line meets the next one's.
      const t = segs[i + 1]!;
      const p1 = off(s.q, s);
      const p2 = off(s.p, s);
      const p3 = off(t.q, t);
      const p4 = off(t.p, t);
      const d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
      if (Math.abs(d) < 1e-9) {
        out.push(p2);
        return;
      }
      const u = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / d;
      out.push([p1[0] + u * (p2[0] - p1[0]), p1[1] + u * (p2[1] - p1[1])]);
    });
    return out;
  };
  const pts = [...side(1), ...side(-1).reverse()];
  return `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
}

const INK = "currentColor";

export function makeKit(inflection: InflectionKey, size: number): Kit {
  const sw = strokeFor(inflection, size);
  const ey = inflection === "ey";
  const gp = inflection === "gp";
  // The host inflection draws the open, exact construction of Global Secondary.
  const gs = inflection === "gs" || inflection === "host";
  const cap = ey ? "round" : gp || inflection === "host" ? "square" : "butt";
  const join = ey ? "round" : "miter";

  const stroke = (paint: Paint, w = sw) => ({
    fill: "none",
    stroke: paint,
    strokeWidth: w,
    strokeLinecap: cap as "round" | "square" | "butt",
    strokeLinejoin: join as "round" | "miter",
  });

  const kit: Kit = {
    inflection,
    sw,
    ey,
    gp,
    gs,
    path(d, o = {}) {
      const paint = o.paint ?? INK;
      if (o.fill) {
        return (
          <path
            d={d}
            fill={paint}
            stroke={ey ? paint : "none"}
            strokeWidth={ey ? sw * 0.6 : undefined}
            strokeLinejoin={ey ? "round" : undefined}
          />
        );
      }
      return <path d={d} {...stroke(paint, o.w ?? sw)} strokeDasharray={o.dash} />;
    },
    rect(x, y, w, h, o = {}) {
      const paint = o.paint ?? INK;
      const r = o.r ?? (ey ? Math.min(3.5, Math.min(w, h) / 3) : 0);
      if (o.fill) return <rect x={x} y={y} width={w} height={h} rx={r} fill={paint} />;
      return <rect x={x} y={y} width={w} height={h} rx={r} {...stroke(paint)} />;
    },
    knot(cx, cy, s, o = {}) {
      const paint = o.paint ?? INK;
      if (ey) {
        return (
          <rect x={cx - s / 2} y={cy - s / 2} width={s} height={s} rx={s * 0.38} fill={paint} />
        );
      }
      if (gp) {
        // The stage mark: a square whose lower-right corner steps in (half wide, a quarter high).
        const x = cx - s / 2;
        const y = cy - s / 2;
        const d = `M${x} ${y}H${x + s}V${y + s * 0.75}H${x + s / 2}V${y + s}H${x}Z`;
        return <path d={d} fill={paint} />;
      }
      const g = s * 0.8;
      return <rect x={cx - g / 2} y={cy - g / 2} width={g} height={g} fill={paint} />;
    },
    openKnot(cx, cy, s, o = {}) {
      const paint = o.paint ?? INK;
      const w = gs ? sw : sw * 0.85;
      const g = gs ? s * 0.8 : s;
      const inset = w / 2;
      return (
        <rect
          x={cx - g / 2 + inset}
          y={cy - g / 2 + inset}
          width={g - w}
          height={g - w}
          rx={ey ? g * 0.3 : 0}
          {...stroke(paint, w)}
        />
      );
    },
    casa(cx, base, w, o = {}) {
      const paint = o.paint ?? INK;
      const half = w / 2;
      const wall = base - w * 0.55;
      const apex = wall - w * 0.45;
      const d = `M${cx} ${apex}L${cx + half} ${wall}V${base}H${cx - half}V${wall}Z`;
      const filled = o.fill ?? !gs;
      if (filled) return kit.path(d, { fill: true, paint });
      return <path d={d} {...stroke(paint)} />;
    },
    dot(cx, cy, r, o = {}) {
      const paint = o.paint ?? INK;
      if (ey) return <circle cx={cx} cy={cy} r={r} fill={paint} />;
      const s = gs ? r * 1.6 : r * 2;
      return <rect x={cx - s / 2} y={cy - s / 2} width={s} height={s} fill={paint} />;
    },
    cutout(body, ...holes) {
      return <path d={[body, ...holes].join("")} fill={INK} fillRule="evenodd" />;
    },
  };
  return kit;
}
