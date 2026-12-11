import "server-only";

import type { AttendanceMonth, AttendanceStatus } from "@/lib/academics/attendance";
import { summariseMonth } from "@/lib/academics/attendance";
import { monthGrid } from "@/lib/academics/figures";
import { monthDays, type WeekRow } from "@/lib/academics/school-days";
import { withActor, type Actor, type Tx } from "@/lib/db";
import type { PdpQuestion } from "@/lib/domain/enums";
import { formatShortDate, formatThreadLabel, limaDateKey, numberWord } from "@/lib/format";

import { childIn, monthOf, schoolTermIn, type SchoolTerm, type SpaceChild } from "./child";
import { DELIVERED } from "./sql";
import type { DayMark, SpacePanelData, SpaceState } from "./types";
import { spaceHref, spaceName } from "./types";

/**
 * Bienestar: how the child is, day by day, as the school records it. Attendance from the
 * section's morning register (public.attendance), and what this bimester's Momentos said
 * about two of the four questions, «Ser» and «Carácter» (counts of real Momentos, with
 * links). No health data, no diagnoses, no scores: nothing here is a judgement of the child.
 */

export interface BienestarMomento {
  id: string;
  week: number;
  label: string;
  question: "ser" | "caracter";
  moment: string;
}

export interface BienestarView {
  child: SpaceChild;
  term: SchoolTerm;
  month: AttendanceMonth;
  /** Delivered Momentos of this bimester on Ser or Carácter, newest first. */
  momentos: BienestarMomento[];
  /** Delivered Momentos of this bimester, any question. */
  bimesterMomentos: number;
  /** The newest delivered Momento (where «Escribirle a su tutora» answers). */
  latestMomentoId: string | null;
}

async function monthIn(
  tx: Tx,
  child: SpaceChild,
  month: string,
  today: string,
): Promise<AttendanceMonth> {
  const days = monthDays(month);
  const first = days[0]!;
  const last = days.at(-1)!;
  const weeks = await tx.query<WeekRow>(
    `select number, starts_on::text as starts_on, ends_on::text as ends_on, is_holiday
       from public.weeks where ends_on >= $1::date and starts_on <= $2::date order by starts_on`,
    [first, last],
  );
  const records = await tx.query<{
    day: string;
    status: AttendanceStatus;
    recorded_at: Date | string;
    recorded_by: string | null;
  }>(
    `select a.day::text as day, a.status, a.recorded_at, sf.display_name as recorded_by
       from public.attendance a left join public.staff sf on sf.id = a.recorded_by
      where a.student_id = $1 and a.day between $2::date and $3::date`,
    [child.id, first, last],
  );
  const yearWeeks = await tx.query<{ starts_on: string }>(
    `select starts_on::text as starts_on from public.weeks
      where school_year = $1 and starts_on <= $2::date and not is_holiday order by starts_on`,
    [child.schoolYear, today],
  );
  const summary = summariseMonth(
    child.id,
    { first_name: child.firstName, stage: child.stage },
    month,
    days,
    weeks,
    new Map(records.map((r) => [r.day, r])),
    today,
  );
  return { ...summary, months: [...new Set(yearWeeks.map((w) => w.starts_on.slice(0, 7)))] };
}

/** Bienestar for one child, read as the guardian. Null when the child is not theirs. */
export async function loadBienestar(
  actor: Actor,
  studentId: string,
  now: Date,
  month?: string,
): Promise<BienestarView | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, async (tx) => {
    const child = await childIn(tx, studentId);
    if (!child) return null;
    const today = limaDateKey(now);
    const term = await schoolTermIn(tx, now, child.schoolYear);
    const attendance = await monthIn(tx, child, month ?? today.slice(0, 7), today);
    const rows = await tx.query<{
      id: string;
      number: number;
      ends_on: string;
      pdp_question: PdpQuestion | null;
      moment: string;
    }>(
      `select w.id, wk.number, wk.ends_on::text as ends_on, w.pdp_question, w.moment
         from public.windows w join public.weeks wk on wk.id = w.week_id
        where w.student_id = $1 and wk.school_year = $2 and wk.number between $3 and $4
          and w.status in ${DELIVERED} and w.moment is not null
        order by wk.number desc`,
      [child.id, child.schoolYear, term.weeks[0], term.weeks[1]],
    );
    const latest = await tx.maybeOne<{ id: string }>(
      `select w.id from public.windows w join public.weeks wk on wk.id = w.week_id
        where w.student_id = $1 and w.status in ${DELIVERED} and w.moment is not null
        order by wk.starts_on desc limit 1`,
      [child.id],
    );
    return {
      child,
      term,
      month: attendance,
      momentos: rows
        .filter((r) => r.pdp_question === "ser" || r.pdp_question === "caracter")
        .map((r) => ({
          id: r.id,
          week: Number(r.number),
          label: formatThreadLabel({ number: Number(r.number), ends_on: r.ends_on }),
          question: r.pdp_question as "ser" | "caracter",
          moment: r.moment,
        })),
      bimesterMomentos: rows.length,
      latestMomentoId: latest?.id ?? null,
    };
  });
}

const dayWord = (n: number) => (n === 1 ? "un día" : `${numberWord(n)} días`);
const timesWord = (n: number) => (n === 1 ? "una vez" : `${numberWord(n)} veces`);

/**
 * The month in one sentence: «Asistió dieciocho días de mayo y llegó tarde una vez.» Pure.
 * Absences come before late arrivals (the one a family most needs to read).
 */
export function attendanceSentence(month: AttendanceMonth): string {
  const c = month.counts;
  const name = monthOf(`${month.month}-01`);
  const attended = c.presente + c.tardanza;
  const absent = c.falta + c.falta_justificada;
  if (attended + absent === 0) return `Todavía no hay asistencia registrada en ${name}.`;
  const lead = attended === 0 ? `No asistió en ${name}` : `Asistió ${dayWord(attended)} de ${name}`;
  if (absent > 0) return `${lead} y faltó ${dayWord(absent)}.`;
  if (c.tardanza > 0) return `${lead} y llegó tarde ${timesWord(c.tardanza)}.`;
  return `${lead}, sin faltas.`;
}

/** Bienestar's state: are this month's school days so far recorded? Pure. */
export function attendanceState(month: AttendanceMonth): SpaceState {
  const recorded = month.days.some((d) => d.recordedAt);
  if (!recorded) return { kind: "sin_registros", label: "Todavía sin registros" };
  const missing = month.counts.sin_registro;
  // «Registro al día», not «Al día»: the state speaks of the record, never of the child.
  if (missing === 0) return { kind: "al_dia", label: "Registro al día" };
  // Days the school has not recorded yet: the record is in course, nothing the family owes.
  return {
    kind: "en_curso",
    label: missing === 1 ? "Un día sin registro" : `${numberWord(missing, true)} días sin registro`,
  };
}

/** The month's marks for the panel figure, Monday-first rows. Pure. */
export function attendanceFigure(month: AttendanceMonth): (DayMark | null)[][] {
  return monthGrid(month.days).weeks.map((week) =>
    week.map((d) => {
      if (!d) return null;
      switch (d.mark) {
        case "presente":
        case "tardanza":
        case "sin_registro":
        case "por_venir":
          return d.mark;
        case "falta":
        case "falta_justificada":
          return "falta";
        default:
          return "sin_clase";
      }
    }),
  );
}

/** The Bienestar panel from its view. Pure. */
export function bienestarPanel(view: BienestarView): SpacePanelData {
  const { child, month } = view;
  const last = month.lastRecorded;
  return {
    key: "bienestar",
    name: spaceName("bienestar", child.stage),
    href: spaceHref("bienestar", child.id, child.stage),
    state: attendanceState(month),
    sentence: attendanceSentence(month),
    source: last
      ? `Registro de asistencia · ${formatShortDate(last.at)}`
      : `Registro de asistencia · ${monthOf(`${month.month}-01`)}`,
    figure: { kind: "asistencia", weeks: attendanceFigure(month) },
  };
}

/** The panel loader for Inicio. */
export async function loadBienestarPanel(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<SpacePanelData | null> {
  const view = await loadBienestar(actor, studentId, now);
  return view ? bienestarPanel(view) : null;
}
