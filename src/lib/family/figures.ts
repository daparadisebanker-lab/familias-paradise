import "server-only";

import type { LegendItem } from "@/components/viz";
import type { Actor, Tx } from "@/lib/db";
import { withActor } from "@/lib/db";
import {
  BEHIND_KINDS,
  type BehindKind,
  type PdpQuestion,
  type Stage,
  type StageVariant,
} from "@/lib/domain/enums";
import { addDays, limaDateKey } from "@/lib/format";
import { tallyBy, threadKnots, type AxisWeek, type Count, type ThreadKnot } from "@/lib/viz";

import { weekAt, type WeekInfo } from "./week";

/**
 * The figures of the family screens (docs/VISUAL_VISION.md §6): the hilo on Inicio, on the
 * year thread and beside a window, and the three small figures of /hilo. Every read goes
 * through withActor, so row-level security decides: a guardian reads only their own verified
 * children, delivered windows only, and only their own replies. The shaping functions below
 * the loaders are pure and unit tested (tests/family/figures.test.ts). Counts only: nothing
 * here scores a child.
 */

/** The delivered states, named here as in queries.ts: a draft never reaches a family figure. */
const DELIVERED = "('entregado', 'abierto', 'respondido')";

/** A delivered window as the figures need it. */
export interface YearWindow {
  id: string;
  week: { number: number };
  pdp: PdpQuestion | null;
  moment: string;
  variant: StageVariant;
  /** Someone in the family has opened it (windows.opened_at). */
  opened: boolean;
}

/** One «detrás» row of a delivered window, with the learning area when it is known. */
export interface BehindFact {
  windowId: string;
  kind: BehindKind;
  /**
   * The learning area the row names, only when the row comes from a syllabus unit
   * (source_ref "syllabus:…") and its text opens with that area ("Comunicación: …"). The
   * unit itself is staff-only under row-level security, so the area is taken from what the
   * family already reads on the window, never guessed.
   */
  area: string | null;
}

/** One child's school year as the family figures draw it. */
export interface FamilyYear {
  studentId: string;
  /** Every week of the child's school year, in order (holiday weeks included). */
  weeks: WeekInfo[];
  /** Week number of today; 0 before the year starts; null once it is over. */
  today: number | null;
  /** Delivered windows of the year, oldest first. */
  windows: YearWindow[];
  /** Ids of the windows this guardian replied to (their own replies only). */
  replied: string[];
  /** «Detrás» rows of the delivered windows (only when asked for). */
  behind: BehindFact[];
}

async function yearOf(
  tx: Tx,
  actor: Actor,
  studentId: string,
  now: Date,
  withBehind: boolean,
): Promise<FamilyYear | null> {
  const s = await tx.maybeOne<{ school_year: number }>(
    `select s.school_year from public.students st join public.sections s on s.id = st.section_id
      where st.id = $1 and st.id in (select app.my_student_ids())`,
    [studentId],
  );
  if (!s) return null;
  const year = Number(s.school_year);
  const weeks = (
    await tx.query<Record<string, unknown>>(
      `select wk.id, wk.number, wk.school_year, wk.starts_on::text as starts_on,
              wk.ends_on::text as ends_on, wk.send_at, wk.is_holiday, wk.holiday_label
         from public.weeks wk where wk.school_year = $1 order by wk.number`,
      [year],
    )
  ).map((r): WeekInfo => ({
    id: String(r.id),
    number: Number(r.number),
    school_year: Number(r.school_year),
    starts_on: String(r.starts_on),
    ends_on: String(r.ends_on),
    send_at: new Date(r.send_at as string | Date),
    is_holiday: Boolean(r.is_holiday),
    holiday_label: (r.holiday_label as string | null) ?? null,
  }));
  const windows = (
    await tx.query<{
      id: string;
      number: number;
      pdp_question: PdpQuestion | null;
      moment: string;
      stage_variant: StageVariant;
      opened: boolean;
    }>(
      `select w.id, wk.number, w.pdp_question, w.moment, w.stage_variant,
              w.opened_at is not null as opened
         from public.windows w join public.weeks wk on wk.id = w.week_id
        where w.student_id = $1 and wk.school_year = $2 and w.status in ${DELIVERED}
          and w.moment is not null and w.question is not null
        order by wk.number`,
      [studentId, year],
    )
  ).map((r): YearWindow => ({
    id: r.id,
    week: { number: Number(r.number) },
    pdp: r.pdp_question ?? null,
    moment: r.moment,
    variant: r.stage_variant,
    opened: Boolean(r.opened),
  }));
  const ids = windows.map((w) => w.id);
  // replies_select: a guardian reads only the replies they sent themselves.
  const replied =
    ids.length === 0 || actor.kind !== "guardian"
      ? []
      : (
          await tx.query<{ window_id: string }>(
            `select distinct window_id from public.replies
              where guardian_id = $1 and window_id = any($2::uuid[])`,
            [actor.id, ids],
          )
        ).map((r) => r.window_id);
  const behind =
    withBehind && ids.length > 0
      ? (
          await tx.query<{
            window_id: string;
            kind: BehindKind;
            text: string;
            source_ref: string | null;
          }>(
            `select b.window_id, b.kind, b.text, b.source_ref from public.window_behind b
              where b.window_id = any($1::uuid[]) order by b.window_id, b.position`,
            [ids],
          )
        ).map((r): BehindFact => ({
          windowId: r.window_id,
          kind: r.kind,
          area: areaOf(r.source_ref, r.text),
        }))
      : [];
  return { studentId, weeks, today: threadToday(weeks, now), windows, replied, behind };
}

/** One child's year for the hilo and the window strip; null when not the guardian's own. */
export async function loadFamilyYear(
  actor: Actor,
  studentId: string,
  now: Date,
  options: { behind?: boolean } = {},
): Promise<FamilyYear | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, (tx) => yearOf(tx, actor, studentId, now, options.behind ?? false));
}

/** Several children's years at once (Inicio), keyed by student id. */
export async function loadFamilyYears(
  actor: Actor,
  studentIds: readonly string[],
  now: Date,
): Promise<Map<string, FamilyYear>> {
  const out = new Map<string, FamilyYear>();
  if (actor.kind !== "guardian" || studentIds.length === 0) return out;
  await withActor(actor, async (tx) => {
    for (const id of studentIds) {
      const y = await yearOf(tx, actor, id, now, false);
      if (y) out.set(id, y);
    }
  });
  return out;
}

// ── Pure shaping ─────────────────────────────────────────────────────────────────────────

/**
 * The «Hoy» of a family figure: the number of the school week that holds `now` (Monday to
 * Sunday, Lima); between two weeks, the last one that started; 0 before the first week (every
 * week is still to come); null once the last week is over (the year reads as complete).
 */
export function threadToday(weeks: readonly WeekInfo[], now: Date): number | null {
  if (weeks.length === 0) return null;
  const current = weekAt(weeks, now);
  if (current) return current.number;
  const day = limaDateKey(now);
  const sorted = [...weeks].sort((a, b) => a.number - b.number);
  if (day < sorted[0]!.starts_on) return 0;
  if (day > addDays(sorted.at(-1)!.starts_on, 6)) return null;
  return sorted.filter((w) => w.starts_on <= day).at(-1)!.number;
}

/** Knots of the hilo: the year's windows, a casa mark where this guardian replied. */
export function yearKnots(year: FamilyYear, href?: (id: string) => string): ThreadKnot[] {
  return threadKnots(year.windows, { replied: year.replied, ...(href ? { href } : {}) });
}

/**
 * The learning area a «detrás» row names: only for a row that comes from a syllabus unit,
 * and only when its text opens with the area and a colon («Comunicación: escribir…»).
 * Anything else (an Early Years row with no area, a Mapa Personal goal) has none.
 */
export function areaOf(sourceRef: string | null, text: string): string | null {
  if (!sourceRef?.startsWith("syllabus:")) return null;
  const m = /^([A-ZÁÉÍÓÚÑ][^:.¿?¡!«»]{1,38}[^\s:]):\s+\S/u.exec(text);
  return m ? m[1]!.trim() : null;
}

/** How families read each kind of «detrás» row (Mapa Personal is «Mi camino» in Early Years). */
export function behindKindLabel(kind: BehindKind, stage: Stage): string {
  switch (kind) {
    case "aprendizaje":
      return "Aprendizaje";
    case "mapa":
      return stage === "early_years" ? "Mi camino" : "Mapa Personal";
    case "valor":
      return "Un valor";
    case "ascend":
      return "Paradise Ascend";
    case "aula":
      return "En el aula";
    case "propuesta":
      return "Una propuesta";
  }
}

/** «Detrás» rows by kind, in the fixed order of the enum; kinds with no rows are left out. */
export function behindByKind(rows: readonly BehindFact[], stage: Stage): Count[] {
  return tallyBy(
    rows,
    (r) => r.kind,
    (k) => behindKindLabel(k as BehindKind, stage),
    BEHIND_KINDS,
  ).filter((c) => c.n > 0);
}

/** Rows with a known learning area, by area: most rows first, then alphabetical. */
export function behindByArea(rows: readonly BehindFact[]): Count[] {
  return tallyBy(
    rows,
    (r) => r.area,
    (a) => a,
  ).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, "es-PE"));
}

/** One column of «La conversación»: a delivered window, opened or not, replied or not. */
export interface ConversationWeek {
  id: string;
  week: number;
  hard: boolean;
  opened: boolean;
  replied: boolean;
}

/** «La conversación»: the year's windows in order, with what home did with each. */
export function conversation(year: Pick<FamilyYear, "windows" | "replied">): {
  weeks: ConversationWeek[];
  delivered: number;
  opened: number;
  replied: number;
  repliedWeeks: number[];
} {
  const replied = new Set(year.replied);
  const weeks = [...year.windows]
    .sort((a, b) => a.week.number - b.week.number)
    .map((w) => ({
      id: w.id,
      week: w.week.number,
      hard: w.variant === "dificil",
      opened: w.opened || replied.has(w.id),
      replied: replied.has(w.id),
    }));
  return {
    weeks,
    delivered: weeks.length,
    opened: weeks.filter((w) => w.opened).length,
    replied: weeks.filter((w) => w.replied).length,
    repliedWeeks: weeks.filter((w) => w.replied).map((w) => w.week),
  };
}

/**
 * The legend of a hilo, trimmed to the marks it draws (a legend lists only what the figure
 * shows): open knots only with a hard week, casa only with a reply, the thread only between
 * two windows in a row, the gap only when a school week had none, and so on.
 */
export function threadLegend(
  axis: readonly AxisWeek[],
  knots: readonly ThreadKnot[],
  today: number | null,
): LegendItem[] {
  const lectiva = new Set(axis.filter((w) => w.state === "lectiva").map((w) => w.number));
  const drawn = knots.filter((k) => lectiva.has(k.week) && (today === null || k.week <= today));
  const weeks = new Set(drawn.map((k) => k.week));
  const order = axis.filter((w) => w.state === "lectiva").map((w) => w.number);
  // Two windows on consecutive school weeks (feriados between them do not count).
  const inARow = order.some((n, i) => i > 0 && weeks.has(n) && weeks.has(order[i - 1]!));
  const gap = order.some((n) => !weeks.has(n));
  const items: LegendItem[] = [];
  if (drawn.some((k) => k.variant !== "dificil"))
    items.push({ mark: "knot", label: "Una ventana" });
  if (drawn.some((k) => k.variant === "dificil"))
    items.push({ mark: "open-knot", label: "Semana difícil" });
  if (drawn.some((k) => k.reply)) items.push({ mark: "casa", label: "Usted respondió" });
  if (inARow) items.push({ mark: "thread", label: "Semanas seguidas" });
  if (gap) items.push({ mark: "gap", label: "Semana sin ventana" });
  const lastAxis = axis.at(-1)?.number ?? 0;
  if (axis.some((w) => w.state === "feriado")) items.push({ mark: "feriado", label: "Feriado" });
  if (today !== null && today < lastAxis) items.push({ mark: "por-venir", label: "Por venir" });
  if (today !== null && today > 0) items.push({ mark: "hoy", label: "Hoy" });
  return items;
}
