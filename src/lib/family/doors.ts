import "server-only";

import type { DoorLine, DoorMomento, StageDoorProps } from "@/components/stage";
import type { DoorFigureData } from "@/components/stage/DoorFigure";
import { withActor, type Actor } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { addDays, formatSection, formatShortDate, limaDateKey, limaParts } from "@/lib/format";

import type { FamilyYear } from "./figures";
import type { HomeChild } from "./queries";
import { formatArrival } from "./week";

/**
 * The family's doors on Inicio (DESIGN_GUIDE §13): one per child, each saying one live line
 * from a real row with its source and date, this week's Momento and the stage's own lead
 * figure. Every row is read as the guardian (withActor: row-level security decides); the
 * builders below are pure and unit tested.
 */

/** The rows a door is built from, for one child. */
export interface DoorFacts {
  /** The newest evidence a teacher recorded (observed up to today). */
  evidence: { what: string; subject: string; on: string; statement: string | null } | null;
  /** Global Secondary: the newest Paradise Ascend record (up to today). */
  ascend: { note: string; on: string; byStudent: boolean } | null;
  /** How many Paradise Ascend records the child has: the figure needs some. */
  ascendCount: number;
  /** This calendar week's attendance, Monday to Friday (only days that are recorded). */
  week: { day: string; status: "presente" | "tardanza" | "falta" | "falta_justificada" }[];
  /** The newest attendance record (up to today). */
  lastAttendance: { day: string; status: string } | null;
  /** True when this week is a holiday week (no classes). */
  holiday: boolean;
}

/** One read for all the children on Inicio. */
export async function loadDoorFacts(
  actor: Actor,
  children: readonly HomeChild[],
  now: Date,
): Promise<Map<string, DoorFacts>> {
  const out = new Map<string, DoorFacts>();
  if (actor.kind !== "guardian" || children.length === 0) return out;
  const today = limaDateKey(now);
  const monday = mondayOf(today);
  const friday = addDays(monday, 4);
  await withActor(actor, async (tx) => {
    for (const { student } of children) {
      const evidence = await tx.maybeOne<{
        what: string;
        subject: string;
        on: string;
        statement: string | null;
      }>(
        `select e.what, cs.name as subject, e.observed_on::text as on, case when st.kind = 'puede_hacer' and char_length(st.text) <= 90 then st.text end as statement
           from public.learning_evidence e
           join public.curriculum_subjects cs on cs.id = e.subject_id
           left join public.curriculum_statements st on st.id = e.statement_id
          where e.student_id = $1 and e.observed_on <= $2::date
          order by e.observed_on desc, e.recorded_at desc limit 1`,
        [student.id, today],
      );
      let ascend: DoorFacts["ascend"] = null;
      let ascendCount = 0;
      if (student.stage === "global_secondary") {
        const a = await tx.maybeOne<{ note: string; on: string; by_student: boolean }>(
          `select note, occurred_on::text as on, by_student from public.ascend_records
            where student_id = $1 and occurred_on <= $2::date
            order by occurred_on desc, created_at desc limit 1`,
          [student.id, today],
        );
        ascend = a ? { note: a.note, on: a.on, byStudent: a.by_student } : null;
        ascendCount = (
          await tx.one<{ n: number }>(
            "select count(*)::int as n from public.ascend_records where student_id = $1",
            [student.id],
          )
        ).n;
      }
      const week = await tx.query<{ day: string; status: DoorFacts["week"][number]["status"] }>(
        `select day::text as day, status from public.attendance
          where student_id = $1 and day between $2::date and $3::date order by day`,
        [student.id, monday, friday],
      );
      const last = await tx.maybeOne<{ day: string; status: string }>(
        `select day::text as day, status from public.attendance
          where student_id = $1 and day <= $2::date order by day desc limit 1`,
        [student.id, today],
      );
      const holiday = await tx.maybeOne<{ is_holiday: boolean }>(
        `select is_holiday from public.weeks
          where school_year = $1 and starts_on <= $2::date and ends_on >= $2::date`,
        [student.schoolYear, monday],
      );
      out.set(student.id, {
        evidence,
        ascend,
        ascendCount,
        week,
        lastAttendance: last,
        holiday: holiday?.is_holiday ?? false,
      });
    }
  });
  return out;
}

/** Monday of the calendar week of a Lima day. Pure. */
export function mondayOf(day: string): string {
  const dow = limaParts(day).weekday; // 0 = Sunday
  return addDays(day, dow === 0 ? -6 : 1 - dow);
}

const ATTENDANCE_WORD: Record<string, string> = {
  presente: "Asistió",
  tardanza: "Llegó tarde",
  falta: "Faltó",
  falta_justificada: "Faltó, con justificación",
};

/**
 * The door's live line: today's attendance when it is not a plain «presente» (a late arrival
 * or an absence is what a family needs to see first, the day it happens), else the newest
 * thing the school recorded about the child's work (an evidence, or in Global Secondary a
 * Paradise Ascend record), else the newest attendance. Never invented: no row, no line. Pure.
 */
export function doorLine(facts: DoorFacts | undefined, today: string): DoorLine | null {
  if (!facts) return null;
  const ev = facts.evidence;
  const as = facts.ascend;
  const a = facts.lastAttendance;
  if (a && a.day === today && a.status !== "presente") return attendanceLine(a, today);
  if (as && (!ev || as.on >= ev.on)) {
    return {
      text: sentence(as.note),
      source: `Paradise Ascend · ${formatShortDate(as.on)}`,
    };
  }
  if (ev) {
    // The evidence says what the child did («Lo presentó ante su aula…»); a short «lo que ya
    // puede hacer» statement says what that was. Without one, the subject does.
    return {
      text: ev.statement
        ? `${sentence(ev.statement).replace(/\.$/, "")}: ${lower(ev.what)}`
        : `Nueva evidencia en ${ev.subject}: ${lower(ev.what)}`,
      source: `Evidencia · ${ev.subject} · ${formatShortDate(ev.on)}`,
    };
  }
  return a ? attendanceLine(a, today) : null;
}

function attendanceLine(a: { day: string; status: string }, today: string): DoorLine {
  const when = a.day === today ? "hoy" : `el ${formatShortDate(a.day).toLocaleLowerCase("es-PE")}`;
  return {
    text: `${ATTENDANCE_WORD[a.status] ?? "Registro de asistencia"} ${when}.`,
    source: `Asistencia · ${formatShortDate(a.day)}`,
  };
}

/** «Lo presentó…» → «lo presentó…», a full stop at the end. */
function lower(text: string): string {
  const t = sentence(text);
  return t.charAt(0).toLocaleLowerCase("es-PE") + t.slice(1);
}

/** A record's note as a sentence: capital first, a full stop at the end. */
function sentence(text: string): string {
  const t = text.trim();
  const s = t.charAt(0).toLocaleUpperCase("es-PE") + t.slice(1);
  return /[.!?…»]$/.test(s) ? s : `${s}.`;
}

/** This week's Momento, as the door says it. Pure. */
export function doorMomento(child: HomeChild, now: Date): DoorMomento {
  const { thisWeek, window, student } = child;
  const name = student.firstName;
  switch (thisWeek.kind) {
    case "entregada":
      return window!.opened
        ? {
            state: "visto",
            text: `Momento de esta semana: llegó el ${formatShortDate(window!.week.send_at).toLocaleLowerCase("es-PE")}`,
            href: `/ventana/${window!.id}`,
            action: "Ver el Momento",
            actionFor: name,
          }
        : {
            state: "nuevo",
            text: "Momento de esta semana: llegó y todavía no lo abren",
            href: `/ventana/${window!.id}`,
            action: "Ver el Momento",
            actionFor: name,
          };
    case "en_camino":
      return {
        state: "en_camino",
        // The hour is said once, by «Próximo Momento» under the doors.
        text: `Su Momento llega ${formatArrival(thisWeek.at, now).split(",")[0]}`,
        ...(window
          ? { href: `/ventana/${window.id}`, action: "Ver el último Momento", actionFor: name }
          : {}),
      };
    case "feriado":
      return {
        state: "sin_momento",
        text: thisWeek.label
          ? `Sin Momento esta semana: ${thisWeek.label}`
          : "Sin Momento: no hay clases",
      };
    case "sin_ventana":
      return {
        state: "sin_momento",
        text: {
          retirada: "El Momento de esta semana fue retirado",
          ausente: `${name} no asistió esta semana: no hay Momento`,
          sin_clases: "Su sección no tuvo clases esta semana",
          ninguna: "Esta semana no hay Momento",
        }[thisWeek.reason],
        ...(window
          ? { href: `/ventana/${window.id}`, action: "Ver el último Momento", actionFor: name }
          : {}),
      };
    case "fuera_de_calendario":
      return { state: "sin_momento", text: "Los Momentos empiezan con el año escolar" };
  }
}

const WEEKDAY_LETTER = ["L", "M", "M", "J", "V"];

/** This week's school days as the door draws them (Early Years' pebbles). Pure. */
export function attendanceFigure(facts: DoorFacts, today: string): DoorFigureData {
  const monday = mondayOf(today);
  const byDay = new Map(facts.week.map((r) => [r.day, r.status]));
  const days = WEEKDAY_LETTER.map((label, i) => {
    const day = addDays(monday, i);
    const status = byDay.get(day);
    const state: "presente" | "ausente" | "sin_clases" | "por_venir" | "sin_registro" =
      facts.holiday
        ? "sin_clases"
        : status === "presente" || status === "tardanza"
          ? "presente"
          : status
            ? "ausente"
            : day >= today
              ? "por_venir"
              : "sin_registro";
    return { label, state };
  });
  const present = days.filter((d) => d.state === "presente").length;
  const recorded = days.filter((d) => d.state === "presente" || d.state === "ausente").length;
  return {
    kind: "dias",
    days,
    caption: facts.holiday
      ? "Esta semana no hay clases"
      : recorded === 0
        ? "Esta semana · todavía sin registro"
        : `Esta semana · vino ${present} de ${recorded} ${recorded === 1 ? "día" : "días"}`,
  };
}

/** The year's Momentos as modules, up to this week (Global Primary). Pure. */
export function momentosFigure(year: FamilyYear): DoorFigureData | null {
  const upto = year.today === null ? (year.weeks.at(-1)?.number ?? 0) : year.today;
  if (upto <= 0) return null;
  const delivered = new Set(year.windows.map((w) => w.week.number));
  const weeks = year.weeks
    .filter((w) => w.number <= upto)
    .map((w) => ({
      number: w.number,
      state: delivered.has(w.number)
        ? ("momento" as const)
        : w.is_holiday
          ? ("feriado" as const)
          : ("sin" as const),
    }));
  const n = year.windows.length;
  return {
    kind: "momentos",
    weeks,
    caption:
      n === 0 ? "Todavía ningún Momento" : `${n} ${n === 1 ? "Momento" : "Momentos"} este año`,
  };
}

/** Paradise Ascend's step for 3.º to 5.º, only when the child has records. Pure. */
export function ascendFigure(grade: number | null, records: number): DoorFigureData | null {
  if (grade === null || grade < 3 || grade > 5 || records === 0) return null;
  const step = (grade - 3) as 0 | 1 | 2;
  const label = { 0: "Explora", 1: "Compara", 2: "Decide y postula" }[step];
  return { kind: "ascend", step, caption: `Paradise Ascend · ${grade}.º · ${label}` };
}

/** «3.º A» → 3 (Global Secondary years only). */
function secondaryGrade(stage: Stage, section: string): number | null {
  if (stage !== "global_secondary") return null;
  const m = /^(\d)\.º/.exec(section);
  return m ? Number(m[1]) : null;
}

/** Every door of Inicio, in the children's order. Pure. */
export function buildDoors(
  children: readonly HomeChild[],
  facts: Map<string, DoorFacts>,
  years: Map<string, FamilyYear>,
  now: Date,
): StageDoorProps[] {
  const today = limaDateKey(now);
  return children.map((c) => {
    const { student } = c;
    const f = facts.get(student.id);
    const year = years.get(student.id) ?? null;
    let figure: DoorFigureData | null = null;
    if (student.stage === "global_primary" && year) figure = momentosFigure(year);
    else if (student.stage === "global_secondary")
      figure = ascendFigure(
        secondaryGrade(student.stage, student.sectionName),
        f?.ascendCount ?? 0,
      );
    if (!figure && f) figure = attendanceFigure(f, today);
    return {
      stage: student.stage,
      childId: student.id,
      href: `/espacios/${student.id}`,
      name: student.firstName,
      section: formatSection(student.sectionName),
      line: doorLine(f, today),
      momento: doorMomento(c, now),
      figure,
      level: 2 as const,
    };
  });
}
