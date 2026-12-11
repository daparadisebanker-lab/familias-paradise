import { PDP_LABEL, PDP_QUESTIONS } from "@/lib/domain/enums";
import type { TelarRow } from "@/lib/review/figures";
import type { AxisWeek } from "@/lib/viz";

import { Loom, type LoomAsideColumn, type LoomRow } from "../Loom";
import { TELAR_LEGEND } from "../legends";
import type { LegendItem } from "../Legend";

/** The four questions as the loom's trailing columns (headers «Ser», «Ofi.», «Car.», «Con.»). */
export const QUESTION_COLUMNS: LoomAsideColumn[] = PDP_QUESTIONS.map((q) => ({
  key: q,
  label: PDP_LABEL[q],
  short: q === "ser" ? "Ser" : `${PDP_LABEL[q].slice(0, 3)}.`,
}));

/** How many weeks the phone telar shows: the last school weeks up to today. */
const PHONE_WEEKS = 6;

function toLoomRows(rows: readonly TelarRow[], withAside: boolean): LoomRow[] {
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    href: r.href,
    note: r.note,
    cells: r.cells,
    aside: withAside
      ? Object.fromEntries(
          PDP_QUESTIONS.map((q) => [q, { kind: "presence" as const, present: r.touched[q] }]),
        )
      : undefined,
  }));
}

/** The weeks of each width: the last six up to today, the year so far, the whole year. */
export function telarWeeks(weeks: readonly AxisWeek[], today: number | null) {
  const upTo = today === null ? [...weeks] : weeks.filter((w) => w.number <= today);
  const lectivas = upTo.filter((w) => w.state !== "feriado");
  const from = lectivas.at(-PHONE_WEEKS)?.number ?? upTo[0]?.number ?? 1;
  return {
    phone: upTo.filter((w) => w.number >= from),
    soFar: upTo,
    year: [...weeks],
  };
}

/** The legend of a telar: only the marks its rows draw (DESIGN_GUIDE §12). */
export function telarLegend(rows: readonly TelarRow[]): LegendItem[] {
  const cells = rows.flatMap((r) => r.cells);
  const has = (mark: LegendItem["mark"]) => {
    if (mark === "knot") return cells.some((c) => c.kind === "knot" && c.variant === "ventana");
    if (mark === "open-knot")
      return cells.some((c) => c.kind === "knot" && c.variant === "dificil");
    if (mark === "casa") return cells.some((c) => c.kind === "knot" && c.reply);
    if (mark.startsWith("state-"))
      return cells.some((c) => c.kind === "state" && `state-${c.state}` === mark);
    if (mark === "presence") return rows.some((r) => Object.values(r.touched).some(Boolean));
    if (mark === "absence") return rows.some((r) => Object.values(r.touched).some((t) => !t));
    return false;
  };
  return TELAR_LEGEND.filter((i) => has(i.mark));
}

/**
 * The telar of one section (VISUAL_VISION §6): students down, weeks across, a knot for each
 * window that reached a family (open for a hard week, a casa under it when the family
 * replied), this week's state in the «Hoy» column, and the four questions after the weeks.
 * Phone: the last six school weeks, names pinned, no question columns (the list under the
 * figure says them). From 600 px: the year so far with the questions. From 1280 px: the
 * whole year, the weeks still to come dotted. Only one of the three is displayed at a time;
 * the others are `display: none`, out of the accessibility tree. Server component.
 */
export function Telar({
  rows,
  weeks,
  today,
  sectionName,
}: {
  rows: readonly TelarRow[];
  /** The whole year's axis (`weekAxis(weekRows, today)`). */
  weeks: readonly AxisWeek[];
  today: number | null;
  sectionName: string;
}) {
  const w = telarWeeks(weeks, today);
  const withAside = toLoomRows(rows, true);
  const caption = (what: string) => `Ventanas de ${sectionName}, ${what}`;
  const span = (ws: AxisWeek[]) =>
    ws.length > 1 ? `semanas ${ws[0]!.number} a ${ws.at(-1)!.number}` : "esta semana";
  return (
    <>
      <div className="tablet:hidden">
        <Loom
          weeks={w.phone}
          today={today}
          rows={toLoomRows(rows, false)}
          rowHeader="Estudiante"
          caption={caption(span(w.phone))}
        />
      </div>
      <div className="hidden tablet:block xl:hidden">
        <Loom
          weeks={w.soFar}
          today={today}
          rows={withAside}
          rowHeader="Estudiante"
          caption={caption(`${span(w.soFar)}, y las preguntas tratadas`)}
          aside={QUESTION_COLUMNS}
        />
      </div>
      <div className="hidden xl:block">
        <Loom
          weeks={w.year}
          today={today}
          rows={withAside}
          rowHeader="Estudiante"
          caption={caption(`el año escolar, y las preguntas tratadas`)}
          aside={QUESTION_COLUMNS}
        />
      </div>
    </>
  );
}
