import type { ReactNode } from "react";

import { lineD, rectD, type Kit } from "./kit";

/**
 * The drawings, one per name, on the 24-unit grid (live area 3–21). Each says what the thing
 * IS in this product, with the product's own marks, never the usual school-portal picture:
 * no mortarboard, no book and apple, no bell, no speech bubble. Where a stage's inflection
 * changes the construction (not only the line), the drawing branches on `k.ey/gp/gs`.
 */

type Drawing = (k: Kit) => ReactNode;

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * A square cut into four panes by the window cross (gap `g`), each pane rounding only its
 * outer corner (radius `r`): the Early Years window as four filled panes, one path.
 */
function panesD(x0: number, y0: number, x1: number, y1: number, g: number, r: number): string {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const a = g / 2;
  const pane = (l: number, t: number, rt: number, b: number, corner: "tl" | "tr" | "br" | "bl") => {
    const P = (x: number, y: number) => `${r3(x)} ${r3(y)}`;
    const arc = (x: number, y: number) => `A${r3(r)} ${r3(r)} 0 0 1 ${P(x, y)}`;
    switch (corner) {
      case "tl":
        return `M${P(l, t + r)}${arc(l + r, t)}L${P(rt, t)}L${P(rt, b)}L${P(l, b)}Z`;
      case "tr":
        return `M${P(l, t)}L${P(rt - r, t)}${arc(rt, t + r)}L${P(rt, b)}L${P(l, b)}Z`;
      case "br":
        return `M${P(l, t)}L${P(rt, t)}L${P(rt, b - r)}${arc(rt - r, b)}L${P(l, b)}Z`;
      default:
        return `M${P(l, t)}L${P(rt, t)}L${P(rt, b)}L${P(l + r, b)}${arc(l, b - r)}Z`;
    }
  };
  return [
    pane(x0, y0, cx - a, cy - a, "tl"),
    pane(cx + a, y0, x1, cy - a, "tr"),
    pane(cx + a, cy + a, x1, y1, "br"),
    pane(x0, cy + a, cx - a, y1, "bl"),
  ].join("");
}

/* ── Family: the eight spaces ─────────────────────────────────────────────────────────── */

/** Bienestar: a spirit level. The bubble rests in the middle: «en equilibrio». */
const bienestar: Drawing = (k) => (
  <>
    {k.rect(2.5, 7.5, 19, 9, { r: k.ey ? 4.5 : 0 })}
    {k.gs ? (
      <>
        {k.path("M9 7.5v9M15 7.5v9")}
        <circle cx="12" cy="12" r="1.9" fill="none" stroke="currentColor" strokeWidth={k.sw} />
      </>
    ) : k.gp ? (
      <>
        {k.path("M8.5 7.5v9M15.5 7.5v9")}
        {k.rect(10, 10, 4, 4, { fill: true })}
      </>
    ) : (
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
    )}
  </>
);

/** Aprendizajes: steps. What the child can now do, one step on from the last. */
const aprendizajes: Drawing = (k) =>
  k.gp ? (
    <>
      {k.rect(3, 15, 5, 5)}
      {k.rect(9.5, 10, 5, 10)}
      {k.rect(16, 4, 5, 16, { fill: true })}
    </>
  ) : k.ey ? (
    <>{k.path("M3.5 20.5V15H9V10H14.5V5H20.5V20.5Z", { fill: true })}</>
  ) : (
    <>
      {k.path("M3 20.5H21")}
      {k.path("M3 20.5V15.5H9V10.5H15V5.5H21V20.5")}
      {k.knot(18, 3.2, 2.6)}
    </>
  );

/** Mapa Personal: four goals around the child; the goal of this bimester is filled. */
const mapa: Drawing = (k) => (
  <>
    {k.path(k.ey ? "M12 7.5V16.5M7.5 12H16.5" : "M12 6.5V17.5M6.5 12H17.5")}
    {k.knot(12, 4.5, 5)}
    {k.openKnot(19.5, 12, 4.5)}
    {k.openKnot(12, 19.5, 4.5)}
    {k.openKnot(4.5, 12, 4.5)}
  </>
);

/** Futuro: a fork. The knot is where the student decides; both ways stay open. */
const futuro: Drawing = (k) => (
  <>
    {k.ey
      ? k.path("M12 21V14C12 10 6 10.5 6 7M12 14C12 10 18 10.5 18 7")
      : k.gp
        ? k.path("M12 21V14M5.5 14H18.5M5.5 14V7.5M18.5 14V7.5")
        : k.path("M12 21V14L6 7.5M12 14L18 7.5")}
    {k.knot(12, 14, k.gs ? 4 : 5)}
    {k.openKnot(k.gp ? 5.5 : 6, 4.5, 4.5)}
    {k.openKnot(k.gp ? 18.5 : 18, 4.5, 4.5)}
  </>
);

/** Comunicación: two voices, one conversation (the conferencia mark, two squares). */
const comunicacion: Drawing = (k) => (
  <>
    {k.rect(9, 3.5, 11.5, 11.5)}
    {k.gs ? (
      <>
        {k.rect(3.5, 9, 11.5, 11.5)}
        {k.path("M6.5 13.5H12M6.5 16.5H10")}
      </>
    ) : k.ey ? (
      k.rect(3, 8.5, 12.5, 12.5, { fill: true, r: 3.5 })
    ) : (
      k.knot(9.25, 14.75, 12.5)
    )}
  </>
);

/** Resumen del bimestre: the milestone diamond over the year's four bimesters. */
const resumen: Drawing = (k) => (
  <>
    {k.gs ? (
      <path
        d="M12 3.5 17.5 9 12 14.5 6.5 9Z"
        fill="none"
        stroke="currentColor"
        strokeWidth={k.sw}
      />
    ) : (
      k.path("M12 3 18 9 12 15 6 9Z", { fill: true })
    )}
    {k.gs ? (
      <>
        {k.path("M3 19.5H21")}
        {k.path("M7.5 17.5v4M12 17.5v4M16.5 17.5v4")}
      </>
    ) : k.gp ? (
      <>
        {k.rect(3, 18, 3.5, 3, { fill: true })}
        {k.rect(7.8, 18, 3.5, 3, { fill: true })}
        {k.rect(12.7, 18, 3.5, 3)}
        {k.rect(17.5, 18, 3.5, 3)}
      </>
    ) : (
      k.path("M4 19.5H7M10.5 19.5H13.5M17 19.5H20")
    )}
  </>
);

/** Ruta de familias: from home, a path still to walk (the figures' «por venir» dots). */
const ruta: Drawing = (k) => (
  <>
    {k.casa(6.5, 20.5, 7)}
    {k.ey
      ? k.path("M11.5 18.5C17 18.5 14.5 8 18.5 7.5", { dash: "0.01 3.2" })
      : k.gp
        ? k.path("M11.5 18.5H16V7.5H18", { dash: "2 2" })
        : k.path("M11.5 18.5L18 8", { dash: "1.5 1.5" })}
    {k.gs ? k.openKnot(19.5, 5.5, 4) : k.knot(19.5, 5.5, 4)}
  </>
);

/** Comunidad: the families together, in a round (circle time). */
const comunidad: Drawing = (k) => {
  if (k.gp) {
    const cells: ReactNode[] = [];
    for (const [x, y] of [
      [4, 4],
      [10, 4],
      [16, 4],
      [4, 10],
      [16, 10],
      [4, 16],
      [10, 16],
      [16, 16],
    ] as const) {
      cells.push(<g key={`${x}-${y}`}>{k.rect(x, y, 4, 4, { fill: true })}</g>);
    }
    return (
      <>
        {cells}
        {k.rect(10, 10, 4, 4)}
      </>
    );
  }
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 6 - Math.PI / 2;
    return [12 + 7.5 * Math.cos(a), 12 + 7.5 * Math.sin(a)] as const;
  });
  return (
    <>
      {k.gs ? (
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth={k.sw} />
      ) : null}
      {pts.map(([x, y], i) => (
        <g key={i}>{k.knot(x, y, k.gs ? 4 : 4.6)}</g>
      ))}
    </>
  );
};

/* ── Family: the pieces of a space ────────────────────────────────────────────────────── */

/** Momento: the window with its mullion cross (the product's signature). */
const momento: Drawing = (k) =>
  k.ey ? (
    <path d={panesD(3, 3, 21, 21, k.sw * 0.9, 4.5)} fill="currentColor" />
  ) : k.gp ? (
    <>
      {k.rect(3.5, 3.5, 17, 17)}
      {k.path("M12 3.5V20.5M3.5 12H20.5")}
      {k.rect(12, 12, 8.5, 8.5, { fill: true })}
    </>
  ) : (
    <>
      {k.rect(3.5, 3.5, 17, 17)}
      {k.path("M12 3.5V20.5M3.5 12H20.5")}
      {k.knot(7.75, 7.75, 3)}
    </>
  );

/** Hilo: the year's thread through its knots. */
const hilo: Drawing = (k) =>
  k.gp ? (
    // Constructed: the thread turns at right angles between the knots, clear of each one.
    <>
      {k.path("M2.5 16H9V8H15V14H21.5")}
      {k.knot(5.5, 16, 4)}
      {k.knot(12, 8, 4)}
      {k.knot(18.5, 14, 4)}
    </>
  ) : (
    <>
      {k.ey
        ? k.path("M2.5 15.5H5C8.5 15.5 8.5 9 12 9S15.5 14 19 14H21.5")
        : k.path("M2.5 15.5H5L12 9L19 14H21.5")}
      {k.knot(5, 15.5, 5)}
      {k.knot(12, 9, 5)}
      {k.knot(19, 14, 5)}
    </>
  );

/** Calendario: the date block (a month band over the day), with the day as a knot. */
const calendario: Drawing = (k) => (
  <>
    {k.rect(3.5, 3.5, 17, 17)}
    {k.gs ? (
      <>
        {k.path("M3.5 8.5H20.5")}
        {k.path("M8 3.5V1.5M16 3.5V1.5")}
      </>
    ) : (
      k.rect(3.5, 3.5, 17, 5.5, { fill: true, r: k.ey ? 2 : 0 })
    )}
    {k.knot(15, 15, 4.5)}
  </>
);

/** Asistencia: the five school days, present. */
const asistencia: Drawing = (k) =>
  k.ey ? (
    <>
      {[4, 8, 12, 16, 20].map((x) => (
        <circle key={x} cx={x} cy="11" r="2.1" fill="currentColor" />
      ))}
      {k.path("M3.5 17H20.5")}
    </>
  ) : k.gp ? (
    <>
      {[2.5, 6.5, 10.5, 14.5, 18.5].map((x) => (
        <g key={x}>{k.rect(x, 9, 3, 3.5, { fill: true })}</g>
      ))}
      {k.path("M3 17H21")}
    </>
  ) : (
    <>
      {k.path("M4 7V15M8 7V15M12 7V15M16 7V15M20 7V15")}
      {k.path("M2.5 18H21.5")}
    </>
  );

/** Evidencia: a piece of work hung on the wall, from its pin. */
const evidencia: Drawing = (k) => (
  <>
    {k.path("M8 9.5 12 5 16 9.5")}
    {k.knot(12, 4.5, 3.5)}
    {k.ey
      ? k.cutout(rectD(3.5, 9.5, 17, 11.5, 3), rectD(7, 12.5, 10, 5.5, 1.5))
      : k.rect(3.5, 9.5, 17, 11.5)}
    {k.gp ? k.rect(6.5, 12.5, 5, 5.5, { fill: true }) : null}
    {k.gs ? k.path("M7 13.5H17M7 16.5H13.5") : null}
  </>
);

/** Aviso: a note, three lines (the calendar's aviso mark). */
const aviso: Drawing = (k) =>
  k.gp ? (
    <>
      {k.rect(3, 4.5, 18, 3.5, { fill: true })}
      {k.rect(3, 10.5, 18, 3.5, { fill: true })}
      {k.rect(3, 16.5, 11, 3.5, { fill: true })}
    </>
  ) : k.ey ? (
    k.path("M4.5 6.5H19.5M4.5 12H19.5M4.5 17.5H13", { w: k.sw * 1.5 })
  ) : (
    <>
      {k.knot(4, 6.5, 2.5)}
      {k.path("M7.5 6.5H21M3 12H21M3 17.5H14")}
    </>
  );

/** Respuesta: the family's reply (casa) joined to its Momento (knot), as in the hilo. */
const respuesta: Drawing = (k) => (
  <>
    {k.knot(12, 5, 5.5)}
    {k.path("M12 8.5V12.5", { w: k.gs ? k.sw : k.sw * 0.75 })}
    {k.casa(12, 21, 11)}
  </>
);

/* ── Staff: the teacher's actions and places ─────────────────────────────────────────── */

/** Captura: the viewfinder and the record button (the one circle in the product). */
const captura: Drawing = (k) => (
  <>
    {k.path("M3.5 8.5V3.5H8.5M15.5 3.5H20.5V8.5M20.5 15.5V20.5H15.5M8.5 20.5H3.5V15.5")}
    {k.gs ? (
      <>
        <circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" strokeWidth={k.sw} />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
      </>
    ) : (
      <circle cx="12" cy="12" r={k.ey ? 4.75 : 4.25} fill="currentColor" />
    )}
  </>
);

/** Borrador: the window, half filled (the telar's «borrador» state). */
const borrador: Drawing = (k) => (
  <>
    {k.rect(3.5, 3.5, 17, 17)}
    {k.ey
      ? k.path("M3.5 12H20.5V17C20.5 19 19 20.5 17 20.5H7C5 20.5 3.5 19 3.5 17Z", { fill: true })
      : k.rect(3.5, 12, 17, 8.5, { fill: true })}
  </>
);

/** Controles: the three checks; two pass (filled), one still open. */
const controles: Drawing = (k) => (
  <>
    {k.knot(5, 5.5, 4.5)}
    {k.knot(5, 12, 4.5)}
    {k.openKnot(5, 18.5, 4.5)}
    {k.path("M10 5.5H21M10 12H21M10 18.5H17")}
  </>
);

/** Revisión y aprobación: the window, approved (filled) with its tick cut out. */
const revision: Drawing = (k) =>
  k.gs ? (
    <>
      {k.rect(3.5, 3.5, 17, 17)}
      {k.path("M7.5 12.5 10.5 15.5 16.5 8.5")}
    </>
  ) : (
    k.cutout(
      rectD(3, 3, 18, 18, k.ey ? 4.5 : 0),
      lineD(
        [
          [7.25, 12.25],
          [10.5, 15.5],
          [16.75, 8.25],
        ],
        k.sw * 1.1,
      ),
    )
  );

/** Respuestas de familias: the replies that came home, side by side. */
const respuestas: Drawing = (k) => (
  <>
    {k.casa(5.5, 19, 6, { fill: k.gs ? false : true })}
    {k.casa(12, 19, 6, { fill: !k.gp && !k.gs })}
    {k.casa(18.5, 19, 6, { fill: k.ey })}
    {k.path("M2.5 21.5H21.5", { w: k.gs ? k.sw : k.sw * 0.75 })}
  </>
);

/**
 * El telar: the loom. Two beams, two warps (the weeks) and two wefts (the students) woven
 * over and under in turn: the section as one cloth that the tutor weaves week by week.
 */
const telar: Drawing = (k) => {
  const ys = [9.5, 14.5];
  const xs = [8.5, 15.5];
  // The gap a thread leaves where it passes under: the other thread, its caps, some air.
  const cap = k.gs ? 0 : k.sw / 2;
  const gap = k.sw / 2 + cap + 0.6;
  const over = (i: number, j: number) => (i + j) % 2 === 0; // true: the warp passes over
  const segs = (from: number, to: number, cuts: number[]) => {
    const out: [number, number][] = [];
    let a = from;
    for (const c of cuts) {
      out.push([a, c - gap]);
      a = c + gap;
    }
    out.push([a, to]);
    return out;
  };
  const d: string[] = [];
  ys.forEach((y, j) => {
    const cuts = xs.filter((_, i) => over(i, j));
    for (const [a, b] of segs(3.5, 20.5, cuts)) d.push(`M${r3(a)} ${y}H${r3(b)}`);
  });
  xs.forEach((x, i) => {
    const cuts = ys.filter((_, j) => !over(i, j));
    for (const [a, b] of segs(5, 19, cuts)) d.push(`M${x} ${r3(a)}V${r3(b)}`);
  });
  const beam = k.gs ? 1.5 : 2.75;
  return (
    <>
      {k.rect(3, 3, 18, beam, { fill: true, r: k.ey ? beam / 2 : 0 })}
      {k.rect(3, 21 - beam, 18, beam, { fill: true, r: k.ey ? beam / 2 : 0 })}
      {k.path(d.join(""))}
    </>
  );
};

/** Mi sección: the room and its places. */
const seccion: Drawing = (k) => (
  <>
    {k.rect(3.5, 3.5, 17, 17)}
    {[8, 12, 16].flatMap((x) =>
      [9, 15].map((y) => <g key={`${x}-${y}`}>{k.dot(x, y, k.gs ? 1.2 : 1.5)}</g>),
    )}
  </>
);

/** Estudiante: one person, built from the knot and the stage mark. */
const estudiante: Drawing = (k) => (
  <>
    {k.gp
      ? k.rect(9, 2.5, 6, 6, { fill: true })
      : k.gs
        ? k.openKnot(12, 5.5, 7)
        : k.knot(12, 5.5, 6)}
    {k.ey
      ? k.path("M5 21V16C5 13.5 7 11.5 9.5 11.5H14.5C17 11.5 19 13.5 19 16V21Z", { fill: true })
      : k.gp
        ? k.path("M5 11H19V17.5H12V21H5Z", { fill: true })
        : k.path("M5.5 11.5H18.5V17.5H12V20.5H5.5Z")}
  </>
);

/** Resultado del bimestre: four bimesters as forms with body (the BimesterForm). */
const resultado: Drawing = (k) => {
  const bars = [
    [3, 13],
    [8, 10],
    [13, 11.5],
    [18, 6],
  ] as const;
  return (
    <>
      {bars.map(([x, top]) => (
        <g key={x}>{k.rect(x, top, 3.5, 20 - top, { fill: !k.gs, r: k.ey ? 1.5 : 0 })}</g>
      ))}
      {k.path("M2 21.5H22", { w: k.gs ? k.sw : k.sw * 0.75 })}
    </>
  );
};

/** Ascend: explora, compara, decide; three stations on one rising path. */
const ascend: Drawing = (k) => (
  <>
    {k.ey
      ? k.path("M5 19C10 19 8 12 12 12S14 5 19 5")
      : k.gp
        ? k.path("M5 19H12V12H19V5")
        : k.path("M5 19L19 5")}
    {k.openKnot(5, 19, 5)}
    {k.openKnot(12, 12, 5)}
    {k.knot(19, 5, 5)}
  </>
);

/** Dirección · la tela: the sections side by side, each square filled by its count. */
const tela: Drawing = (k) => {
  const fills = [1, 0.5, 1, 0.5, 1, 0, 1, 1, 0.5];
  return (
    <>
      {fills.map((f, i) => {
        const x = 3 + (i % 3) * 6.5;
        const y = 3 + Math.floor(i / 3) * 6.5;
        return (
          <g key={i}>
            {k.rect(x + 0.25, y + 0.25, 4.5, 4.5, { r: k.ey ? 1.2 : 0 })}
            {f > 0
              ? k.rect(x, y + 5 * (1 - f), 5, 5 * f, {
                  fill: true,
                  r: k.ey && f === 1 ? 1.2 : 0,
                })
              : null}
          </g>
        );
      })}
    </>
  );
};

/** Envío del viernes: the Momento leaves for home. */
const envio: Drawing = (k) => (
  <>
    {k.ey ? (
      <path d={panesD(2.5, 6.5, 13.5, 17.5, k.sw * 0.8, 3)} fill="currentColor" />
    ) : (
      <>
        {k.rect(3, 7, 10, 10)}
        {k.path("M8 7V17M3 12H13")}
        {k.gp ? k.rect(8, 12, 5, 5, { fill: true }) : null}
      </>
    )}
    {k.path("M16 12H21.5M18.5 8.75 21.75 12 18.5 15.25")}
  </>
);

/**
 * La semana (the teacher's home): the week as a rule with five days on it, the days done
 * as knots, today's knot larger with the «Hoy» hairline through it, the days to come open.
 */
const semana: Drawing = (k) => (
  <>
    {k.path("M3 6.5H21")}
    {k.knot(4.5, 13.5, 3)}
    {k.knot(8.25, 13.5, 3)}
    {k.path("M12 6.5V20.5")}
    {k.knot(12, 13.5, 5)}
    {k.openKnot(15.75, 13.5, 3)}
    {k.openKnot(19.5, 13.5, 3)}
  </>
);

/** Sílabos: the course on one page, its four bimesters down the margin, this one filled. */
const silabo: Drawing = (k) => (
  <>
    {k.rect(4, 3, 16, 18)}
    {[7, 10.4, 13.8, 17.2].map((y, i) => (
      <g key={y}>
        {i === 1 ? k.knot(8, y, 3) : k.dot(8, y, 0.9)}
        {k.path(`M11.5 ${y}H${i === 3 ? 14 : 16.5}`)}
      </g>
    ))}
  </>
);

export const DRAWINGS = {
  // The eight spaces
  bienestar,
  aprendizajes,
  mapa,
  futuro,
  comunicacion,
  resumen,
  ruta,
  comunidad,
  // The pieces of a space
  momento,
  hilo,
  calendario,
  asistencia,
  evidencia,
  aviso,
  respuesta,
  // Staff
  captura,
  borrador,
  controles,
  revision,
  respuestas,
  telar,
  seccion,
  estudiante,
  resultado,
  ascend,
  tela,
  envio,
  // The teacher's home
  semana,
  silabo,
} satisfies Record<string, Drawing>;

export type StageIconName = keyof typeof DRAWINGS;
