import type { LoomAsideColumn, LoomRow, Series, Step } from "@/components/viz";
import { withActor } from "@/lib/db";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { formatDateTime, formatSection } from "@/lib/format";
import { weekAt } from "@/lib/student/week";
import { weekAxis, type AxisWeek, type StageAttr, type WeekCount } from "@/lib/viz";

import type { LeaderRef } from "./dashboard";
import { byStage, toNumber, type SectionRow, type Totals } from "./measures";

/**
 * The leadership figures (VISUAL_VISION §6: la tela, el recorrido de la semana, tendencia,
 * equidad). Every number comes from app.insights_rows (migration 0800), called once for all
 * the weeks already sent, under the person's own claims (withActor): leadership sees every
 * stage, a coordinator only theirs, and nobody sees a window, a reply or a family here.
 * The shaping below is pure so it can be tested without a database.
 */

/** A school week as the figures need it. */
export interface FigureWeekRow {
  id: string;
  number: number;
  starts_on: string;
  ends_on: string;
  send_at: Date;
  is_holiday: boolean;
  holiday_label: string | null;
}

/** One section in one sent week: the counts the tela and the trend draw. */
export type FigureCell = Pick<
  SectionRow,
  | "week_id"
  | "section_id"
  | "section_name"
  | "stage"
  | "enrolled"
  | "no_classes"
  | "delivered"
  | "opened_before_monday"
  | "replied"
>;

export interface DireccionFigures {
  /** The axis: every school week from the first to `today` (or to the last week sent). */
  weeks: AxisWeek[];
  /** The week in progress now (marked «Hoy»), or null outside the school year. */
  today: number | null;
  /** Sections × weeks: the tela. */
  tela: LoomRow[];
  /** Delivered, opened before Monday, replied: the small multiples. */
  trend: Series[];
  /** Week numbers already sent (their Friday delivery has passed). */
  sent: number[];
  /** Any section had a week without classes (a dashed square in the tela). */
  anyNoClasses: boolean;
}

/** The `data-stage` value of a database stage. */
export function stageAttr(stage: SectionRow["stage"]): StageAttr {
  return stage.replace("_", "-") as StageAttr;
}

/**
 * The weeks to draw: from week 1 to the week in progress (`today`), or, outside the school
 * year, to the last week already sent. Later weeks are left out: the tela is the year so far.
 */
export function figureAxis(
  weeks: readonly FigureWeekRow[],
  today: number | null,
  now: Date,
): AxisWeek[] {
  const lastSent = Math.max(
    0,
    ...weeks.filter((w) => !w.is_holiday && w.send_at <= now).map((w) => w.number),
  );
  const through = Math.max(today ?? 0, lastSent);
  return weekAxis(
    weeks.filter((w) => w.number <= through),
    today,
  );
}

/** The tela's one summary column: the section's students, the whole every square fills to. */
export const TELA_ASIDE: LoomAsideColumn[] = [
  { key: "estudiantes", label: "Estudiantes de la sección", short: "Est." },
];

/**
 * La tela: one row per section (stages in the school's order, then by name), one share
 * square per sent week (n delivered of n enrolled; a week without classes is a dashed square).
 * The stage is the row's labelled tag; every cell leads to that week's dashboard and is named
 * with both numbers («13 de 16 estudiantes recibieron su ventana»); the row ends with the
 * section's students, so the whole is on screen, not only the fill.
 */
export function telaRows(
  cells: readonly FigureCell[],
  weekNumber: ReadonlyMap<string, number>,
  href: (week: number) => string,
): LoomRow[] {
  const sections = new Map<string, FigureCell[]>();
  for (const c of cells) {
    if (!weekNumber.has(c.week_id)) continue;
    const list = sections.get(c.section_id) ?? [];
    list.push(c);
    sections.set(c.section_id, list);
  }
  const heads = [...sections.values()].map((list) => list[0]!);
  return byStage(heads)
    .flatMap((g) => [...g.rows].sort((a, b) => a.section_name.localeCompare(b.section_name, "es")))
    .map((head) => {
      const list = sections.get(head.section_id)!;
      return {
        id: head.section_id,
        label: formatSection(head.section_name),
        note: STAGE_LABEL[head.stage],
        stage: stageAttr(head.stage),
        cells: list
          .map((c) => {
            const week = weekNumber.get(c.week_id)!;
            const of = c.no_classes ? 0 : c.enrolled;
            return {
              week,
              kind: "share" as const,
              n: c.delivered,
              of,
              href: href(week),
              label:
                of > 0
                  ? `${c.delivered} de ${c.enrolled} estudiantes recibieron su ventana`
                  : "Sin clases esta semana",
            };
          })
          .sort((a, b) => a.week - b.week),
        aside: { estudiantes: { kind: "count" as const, n: head.enrolled } },
      };
    });
}

/**
 * The trend: per sent week, the school's (or the coordinator's stages') totals. Each series
 * carries the whole it is counted out of, the same as everywhere else on the screen: windows
 * delivered out of the students; opened before Monday and replied out of the windows
 * delivered.
 */
export function trendSeries(
  cells: readonly FigureCell[],
  weekNumber: ReadonlyMap<string, number>,
): Series[] {
  const sum = new Map<
    number,
    { enrolled: number; delivered: number; opened: number; replied: number }
  >();
  for (const c of cells) {
    const week = weekNumber.get(c.week_id);
    if (week === undefined) continue;
    const s = sum.get(week) ?? { enrolled: 0, delivered: 0, opened: 0, replied: 0 };
    s.enrolled += c.enrolled;
    s.delivered += c.delivered;
    s.opened += c.opened_before_monday;
    s.replied += c.replied;
    sum.set(week, s);
  }
  const weeks = [...sum.keys()].sort((a, b) => a - b);
  const series = (pick: (s: NonNullable<ReturnType<typeof sum.get>>) => number): WeekCount[] =>
    weeks.map((week) => ({ week, n: pick(sum.get(week)!) }));
  const students = series((s) => s.enrolled);
  const delivered = series((s) => s.delivered);
  return [
    {
      key: "entregadas",
      label: "Estudiantes que recibieron su ventana",
      values: delivered,
      of: students,
    },
    {
      key: "abiertas",
      label: "Ventanas abiertas antes del lunes",
      values: series((s) => s.opened),
      of: delivered,
    },
    {
      key: "respondidas",
      label: "Ventanas con respuesta de la familia",
      values: series((s) => s.replied),
      of: delivered,
    },
  ];
}

/**
 * El recorrido de la semana: from the moment captured to the family's reply, as counts of
 * the week shown, each written with the whole it comes from («99 de 150»): moments out of
 * the students, drafts and approvals out of the moments, deliveries out of the students,
 * openings and replies out of the windows delivered. Before the Friday send the last three
 * steps are still to come and say so.
 */
export function weekSteps(
  t: Pick<
    Totals,
    | "enrolled"
    | "with_moment"
    | "drafted"
    | "approved_by_deadline"
    | "delivered"
    | "opened_before_monday"
    | "replied"
  >,
  deadlinePassed: boolean,
  sendAt: Date,
): Step[] {
  const later = deadlinePassed ? undefined : "Por venir";
  const sent = deadlinePassed ? t.delivered : undefined;
  return [
    {
      key: "momento",
      label: "Momentos registrados",
      n: t.with_moment,
      of: t.enrolled,
      note: "De los estudiantes",
    },
    {
      key: "borrador",
      label: "Con borrador automático",
      n: t.drafted,
      of: t.with_moment,
      note: "De los momentos",
    },
    {
      key: "aprobada",
      label: "Aprobadas",
      n: t.approved_by_deadline,
      of: t.with_moment,
      note: deadlinePassed ? "De los momentos · al envío" : "De los momentos · hasta ahora",
    },
    {
      key: "entregada",
      label: "Entregadas",
      n: t.delivered,
      of: deadlinePassed ? t.enrolled : undefined,
      note: later ?? formatDateTime(sendAt),
    },
    {
      key: "abierta",
      label: "Abiertas antes del lunes",
      n: t.opened_before_monday,
      of: sent,
      note: later ?? "De las entregadas",
    },
    {
      key: "respuesta",
      label: "Con respuesta de la familia",
      n: t.replied,
      of: sent,
      note: later ?? "De las entregadas · hasta hoy",
    },
  ];
}

/** One section in the equity figure: how many of its students have gone two weeks or more. */
export interface EquitySection {
  section_id: string;
  label: string;
  stage: SectionRow["stage"];
  /** Students two school weeks or more without a delivered window. */
  without: number;
  /** Students in the section (the whole the marks are drawn against). */
  enrolled: number;
}

/**
 * Equity as marks per section, in the school's order: every section the person may see,
 * with zero where nobody is waiting (a zero says something too).
 */
export function equitySections(
  equity: readonly {
    section_id: string;
    section_name: string;
    stage: SectionRow["stage"];
    students: number;
  }[],
  rows: readonly Pick<SectionRow, "section_id" | "enrolled">[],
): EquitySection[] {
  const enrolled = new Map(rows.map((r) => [r.section_id, r.enrolled]));
  return byStage([...equity])
    .flatMap((g) => [...g.rows].sort((a, b) => a.section_name.localeCompare(b.section_name, "es")))
    .map((e) => ({
      section_id: e.section_id,
      label: formatSection(e.section_name),
      stage: e.stage,
      without: e.students,
      enrolled: Math.max(enrolled.get(e.section_id) ?? 0, e.students),
    }));
}

/** Reads the figures for the person asking, for the school year of the week shown. */
export async function loadFigures(
  actor: LeaderRef,
  now: Date,
  schoolYear: number,
  href: (week: number) => string,
): Promise<DireccionFigures> {
  return withActor(actor, async (tx) => {
    const weeks = (
      await tx.query<Record<string, unknown>>(
        `select id, number, starts_on::text as starts_on, ends_on::text as ends_on, send_at,
                is_holiday, holiday_label
           from public.weeks where school_year = $1 order by number`,
        [schoolYear],
      )
    ).map((r): FigureWeekRow => ({
      id: String(r.id),
      number: Number(r.number),
      starts_on: String(r.starts_on),
      ends_on: String(r.ends_on),
      send_at: new Date(r.send_at as string),
      is_holiday: Boolean(r.is_holiday),
      holiday_label: (r.holiday_label as string | null) ?? null,
    }));
    const current = await weekAt(tx, now);
    const inYear = current && weeks.some((w) => w.id === current.id) ? current.number : null;
    const sentWeeks = weeks.filter((w) => !w.is_holiday && w.send_at <= now);
    const weekNumber = new Map(sentWeeks.map((w) => [w.id, w.number]));
    const cells: FigureCell[] =
      sentWeeks.length === 0
        ? []
        : (
            await tx.query<Record<string, unknown>>(
              `select week_id, section_id, section_name, stage::text as stage, enrolled, no_classes,
                      delivered, opened_before_monday, replied
                 from app.insights_rows($1::uuid[])`,
              [sentWeeks.map((w) => w.id)],
            )
          ).map((r) => ({
            week_id: String(r.week_id),
            section_id: String(r.section_id),
            section_name: String(r.section_name),
            stage: r.stage as SectionRow["stage"],
            enrolled: toNumber(r.enrolled) ?? 0,
            no_classes: Boolean(r.no_classes),
            delivered: toNumber(r.delivered) ?? 0,
            opened_before_monday: toNumber(r.opened_before_monday) ?? 0,
            replied: toNumber(r.replied) ?? 0,
          }));
    return {
      weeks: figureAxis(weeks, inYear, now),
      today: inYear,
      tela: telaRows(cells, weekNumber, href),
      trend: trendSeries(cells, weekNumber),
      sent: sentWeeks.map((w) => w.number),
      anyNoClasses: cells.some((c) => c.no_classes),
    };
  });
}
