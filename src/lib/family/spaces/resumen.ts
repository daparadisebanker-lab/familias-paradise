import "server-only";

import type { AttendanceMonth, AttendanceStatus } from "@/lib/academics/attendance";
import {
  BIMESTER_CALENDAR,
  BIMESTER_ROMAN,
  BIMESTERS,
  bimesterName,
  type Bimester,
} from "@/lib/academics/bimesters";
import { loadEvents } from "@/lib/academics/events";
import { GRADING_SCALE, scaleLevel } from "@/lib/academics/scale";
import { isoWeekday } from "@/lib/academics/school-days";
import type { CalendarEvent } from "@/lib/calendar/types";
import { withActor, type Actor } from "@/lib/db";
import type { PdpQuestion } from "@/lib/domain/enums";
import { addDays, formatThreadLabel, limaDateKey, numberWord } from "@/lib/format";
import { tallyByQuestion, type QuestionCounts } from "@/lib/viz";

import { childIn, schoolTermIn, type SchoolTerm, type SpaceChild } from "./child";
import { DELIVERED } from "./sql";
import type { SpacePanelData } from "./types";
import { spaceHref, spaceName } from "./types";

/**
 * Resumen del bimestre: a summary of records, not a narrative. Everything on it is a row the
 * school already holds for the child in one bimester, each with its date and source: the
 * Momentos delivered (and which of the four questions they spoke of), attendance in words,
 * the evidence and the bimester result per subject on the scale in use (the example scale,
 * labelled so), and the next dates. Nobody writes it by hand. The bimesters are the example
 * split until the school's calendar arrives (BIMESTER_CALENDAR), and the page says so.
 */

export interface SummaryMomento {
  id: string;
  week: number;
  label: string;
  pdp: PdpQuestion | null;
  moment: string;
}

export interface SummarySubject {
  id: string;
  name: string;
  evidence: number;
  lastEvidence: string | null;
  result: {
    value: string;
    name: string;
    step: number;
    of: number;
    recordedAt: Date;
    recordedBy: string | null;
  } | null;
}

export interface BimesterSummary {
  child: SpaceChild;
  term: SchoolTerm;
  bimester: Bimester;
  /** Bimesters that can be read (begun so far), oldest first. */
  available: Bimester[];
  from: string | null;
  to: string | null;
  /** True while the bimester is still running. */
  inCourse: boolean;
  momentos: SummaryMomento[];
  questions: QuestionCounts;
  attendance: AttendanceMonth["counts"];
  /** Last day counted for attendance (yesterday, or the bimester's end). */
  attendanceUntil: string | null;
  subjects: SummarySubject[];
  /** Dates still ahead for the child's section (and the next Momento). */
  next: CalendarEvent[];
  nextMomento: Date | null;
  lastRecordedAt: Date | null;
}

export function parseBimester(v: string | string[] | undefined): Bimester | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return n === 1 || n === 2 || n === 3 || n === 4 ? n : null;
}

export async function loadBimesterSummary(
  actor: Actor,
  studentId: string,
  now: Date,
  asked: Bimester | null = null,
): Promise<BimesterSummary | null> {
  if (actor.kind !== "guardian") return null;
  const today = limaDateKey(now);
  const base = await withActor(actor, async (tx) => {
    const child = await childIn(tx, studentId);
    if (!child) return null;
    const term = await schoolTermIn(tx, now, child.schoolYear);
    const available = BIMESTERS.filter((b) => b <= term.bimester);
    const bimester = asked && available.includes(asked) ? asked : term.bimester;
    const [first, last] = BIMESTER_CALENDAR.weeks[bimester - 1]!;
    const weeks = await tx.query<{
      number: number;
      starts_on: string;
      ends_on: string;
      is_holiday: boolean;
      send_at: Date | string;
    }>(
      `select number, starts_on::text as starts_on, ends_on::text as ends_on, is_holiday, send_at
         from public.weeks where school_year = $1 order by number`,
      [child.schoolYear],
    );
    const mine = weeks.filter((w) => w.number >= first && w.number <= last);
    const from = mine[0]?.starts_on ?? null;
    const to = mine.at(-1)?.ends_on ?? null;
    const momentos = await tx.query<{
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
        order by wk.number`,
      [child.id, child.schoolYear, first, last],
    );
    // Attendance: the bimester's school days before today.
    const until = to && to < today ? to : addDays(today, -1);
    const records =
      from && until >= from
        ? await tx.query<{ day: string; status: AttendanceStatus; recorded_at: Date | string }>(
            `select day::text as day, status, recorded_at from public.attendance
              where student_id = $1 and day between $2::date and $3::date`,
            [child.id, from, until],
          )
        : [];
    const counts = { presente: 0, tardanza: 0, falta_justificada: 0, falta: 0, sin_registro: 0 };
    for (const r of records) counts[r.status] += 1;
    const recorded = new Set(records.map((r) => r.day));
    for (const w of mine) {
      if (w.is_holiday) continue;
      for (let d = w.starts_on; d <= w.ends_on && d <= until; d = addDays(d, 1)) {
        if (isoWeekday(d) <= 5 && !recorded.has(d)) counts.sin_registro += 1;
      }
    }
    const subjects = await tx.query<{ id: string; name: string }>(
      `select id, name from public.curriculum_subjects
        where stage = $1 and grade = app.section_grade($2) order by position`,
      [child.stage, child.gradeLabel],
    );
    const evidence = await tx.query<{
      subject_id: string;
      observed_on: string;
      recorded_at: Date | string;
    }>(
      `select subject_id, observed_on::text as observed_on, recorded_at
         from public.learning_evidence where student_id = $1 and bimester = $2`,
      [child.id, bimester],
    );
    const results = await tx.query<{
      subject_id: string;
      scale_id: string;
      scale_value: string;
      recorded_at: Date | string;
      recorded_by: string | null;
    }>(
      `select r.subject_id, r.scale_id, r.scale_value, r.recorded_at,
              sf.display_name as recorded_by
         from public.learning_results r left join public.staff sf on sf.id = r.recorded_by
        where r.student_id = $1 and r.bimester = $2`,
      [child.id, bimester],
    );
    const nextMomento =
      weeks
        .filter((w) => !w.is_holiday && new Date(w.send_at).getTime() > now.getTime())
        .map((w) => new Date(w.send_at))
        .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
    const stamps = [
      ...records.map((r) => new Date(r.recorded_at).getTime()),
      ...evidence.map((e) => new Date(e.recorded_at).getTime()),
      ...results.map((r) => new Date(r.recorded_at).getTime()),
    ];
    return {
      child,
      term,
      bimester,
      available,
      from,
      to,
      inCourse: bimester === term.bimester && (to === null || today <= to),
      momentos: momentos.map((m) => ({
        id: m.id,
        week: Number(m.number),
        label: formatThreadLabel({ number: Number(m.number), ends_on: m.ends_on }),
        pdp: m.pdp_question,
        moment: m.moment,
      })),
      questions: tallyByQuestion(momentos.map((m) => ({ pdp: m.pdp_question }))),
      attendance: counts,
      attendanceUntil: from && until >= from ? until : null,
      subjects: subjects.map((s) => {
        const ev = evidence.filter((e) => e.subject_id === s.id);
        const r = results.find((x) => x.subject_id === s.id);
        const lvl = r ? scaleLevel(r.scale_id, r.scale_value) : null;
        return {
          id: s.id,
          name: s.name,
          evidence: ev.length,
          lastEvidence:
            ev
              .map((e) => e.observed_on)
              .sort()
              .at(-1) ?? null,
          result:
            r && lvl
              ? {
                  value: lvl.level.value,
                  name: lvl.level.name,
                  step: lvl.step,
                  of: lvl.of,
                  recordedAt: new Date(r.recorded_at),
                  recordedBy: r.recorded_by,
                }
              : null,
        };
      }),
      nextMomento,
      lastRecordedAt: stamps.length ? new Date(Math.max(...stamps)) : null,
    };
  });
  if (!base) return null;
  const events = await loadEvents(actor, {
    from: today,
    sectionId: base.child.sectionId,
    limit: 6,
  });
  return { ...base, next: events.filter((e) => e.kind !== "momento") };
}

/** The scale's label, for the page (families read the example wording, decision 4). */
export const SUMMARY_SCALE_LABEL = GRADING_SCALE.label;

/** The Resumen panel. Pure (unit tested). */
export function resumenPanel(s: BimesterSummary): SpacePanelData {
  const { child, term } = s;
  const n = s.momentos.length;
  const ev = s.subjects.reduce((a, x) => a + x.evidence, 0);
  const name = bimesterName(s.bimester);
  const momentos = `${numberWord(n, true, "m")} ${n === 1 ? "Momento" : "Momentos"}`;
  const evidences = `${numberWord(ev)} ${ev === 1 ? "evidencia" : "evidencias"}`;
  const [first, last] = BIMESTER_CALENDAR.weeks[s.bimester - 1]!;
  const length = last - first + 1;
  return {
    key: "resumen",
    name: spaceName("resumen", child.stage),
    href: spaceHref("resumen", child.id, child.stage),
    state: s.inCourse
      ? { kind: "en_curso", label: `Semana ${term.weeksSoFar} de ${length}` }
      : { kind: "al_dia", label: `${name} cerrado` },
    sentence:
      n + ev === 0
        ? `El ${name} todavía no tiene registros de ${child.firstName}.`
        : `${momentos} y ${evidences} en ${s.inCourse ? "lo que va del" : "el"} ${name}.`,
    source: `Registros del colegio · ${BIMESTER_CALENDAR.label}`,
    figure: {
      kind: "bimestres",
      bimesters: BIMESTERS.map((b) => ({
        roman: BIMESTER_ROMAN[b],
        state: b < term.bimester ? "hecho" : b === term.bimester ? "en_curso" : "por_venir",
        fill:
          b < term.bimester ? 1 : b === term.bimester ? Math.min(1, term.weeksSoFar / length) : 0,
      })),
    },
  };
}

export async function loadResumenPanel(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<SpacePanelData | null> {
  const s = await loadBimesterSummary(actor, studentId, now);
  return s ? resumenPanel(s) : null;
}
