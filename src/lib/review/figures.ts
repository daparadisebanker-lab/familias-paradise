import { withActor, type Actor, type Tx } from "@/lib/db";
import {
  PDP_LABEL,
  PDP_QUESTIONS,
  type PdpQuestion,
  type Stage,
  type WindowStatus,
} from "@/lib/domain/enums";
import { formatThreadLabel, limaDateKey, studentShortName } from "@/lib/format";
import type { WeekRowLike } from "@/lib/viz";

import { reviewWeek } from "./schedule";
import type { ReviewRow, ReviewState } from "./types";

/**
 * The tutor's and teachers' figures (docs/VISUAL_VISION.md §6, «Tutor and teachers»): the
 * telar of a section (students down, the year's weeks across), one student's year, and the
 * counts behind the week's progress on Revisión, Respuestas and Estudiantes. Every read runs
 * under the person's own identity (`withActor`), so row-level security decides what they
 * see: sections come from `app.my_section_ids()` (tutor, assigned teacher, active delegate),
 * windows and replies from the section policies. The shaping functions are pure and unit
 * tested (tests/review/figures.test.ts). Counts only: no scores, no ranks, no comparisons.
 */
type StaffActor = Extract<Actor, { kind: "staff" }>;

/** The state marks of the telar (src/components/viz/marks.tsx `StateMarkKind`). */
export type TelarState = "sin_momento" | "capturado" | "borrador" | "por_revisar" | "aprobado";

/** How this person stands in a section: tutor, delegate for the week, or assigned teacher. */
export type SectionRole = "tutor" | "delegate" | "teacher";

export interface TelarSection {
  id: string;
  name: string;
  stage: Stage;
  role: SectionRole;
}

/** A delivered window on a student's row. */
export interface TelarWindow {
  id: string;
  week: number;
  pdp: PdpQuestion | null;
  variant: "ventana" | "dificil";
  moment: string;
  replied: boolean;
}

/** This week's window of one student, where it stands. */
export interface TelarCurrent {
  windowId: string | null;
  status: WindowStatus | null;
  absent: boolean;
  openFlags: number;
}

export interface TelarStudent {
  id: string;
  firstName: string;
  shortName: string;
  delivered: TelarWindow[];
  current: TelarCurrent;
}

export interface TelarData {
  now: string;
  schoolYear: number;
  /** The review week (the weekend belongs to the week that just ended). */
  week: { id: string; number: number; isHoliday: boolean; captureOpen: boolean };
  /** The section has no classes this week (week marker). */
  sectionOff: boolean;
  sections: TelarSection[];
  section: TelarSection | null;
  weeks: WeekRowLike[];
  students: TelarStudent[];
}

const DELIVERED = new Set<WindowStatus>(["entregado", "abierto", "respondido"]);
const iso = (v: unknown) => (v instanceof Date ? v : new Date(String(v))).toISOString();
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v));

/** The sections this person may see, as tutor first, then delegate, then teacher. */
async function mySections(tx: Tx, actor: StaffActor, weekId: string): Promise<TelarSection[]> {
  const rows = await tx.query<{
    id: string;
    name: string;
    stage: Stage;
    tutor: boolean;
    delegate: boolean;
  }>(
    `select s.id, s.name, s.stage, s.tutor_staff_id is not distinct from $1 as tutor,
            exists (select 1 from public.approval_delegations d
                     where d.section_id = s.id and d.delegate_staff_id = $1
                       and d.week_id = $2 and d.revoked_at is null) as delegate
       from public.sections s
      where s.id in (select app.my_section_ids())
      order by s.name`,
    [actor.id, weekId],
  );
  const role = (r: (typeof rows)[number]): SectionRole =>
    r.tutor ? "tutor" : r.delegate ? "delegate" : "teacher";
  const rank: Record<SectionRole, number> = { tutor: 0, delegate: 1, teacher: 2 };
  return rows
    .map((r) => ({ id: r.id, name: r.name, stage: r.stage, role: role(r) }))
    .sort((a, b) => rank[a.role] - rank[b.role]);
}

async function schoolWeeks(tx: Tx, schoolYear: number): Promise<WeekRowLike[]> {
  const rows = await tx.query<Record<string, unknown>>(
    `select number, starts_on, ends_on, is_holiday, holiday_label from public.weeks
      where school_year = $1 order by number`,
    [schoolYear],
  );
  return rows.map((r) => ({
    number: Number(r.number),
    starts_on: day(r.starts_on),
    ends_on: day(r.ends_on),
    is_holiday: Boolean(r.is_holiday),
    holiday_label: (r.holiday_label as string | null) ?? null,
  }));
}

/**
 * The telar of one of this person's sections: its students, their delivered windows of the
 * school year (with whether a family replied, as far as the person may read replies) and
 * where this week's window stands. Null when no school week has started.
 */
export async function loadTelar(
  actor: StaffActor,
  options: { sectionId?: string | null; now: Date },
): Promise<TelarData | null> {
  const { now } = options;
  return withActor(actor, async (tx) => {
    const week = await reviewWeek(tx, now);
    if (!week) return null;
    const sections = await mySections(tx, actor, week.id);
    const section = sections.find((s) => s.id === options.sectionId) ?? sections[0] ?? null;
    const base: TelarData = {
      now: now.toISOString(),
      schoolYear: week.school_year,
      week: {
        id: week.id,
        number: week.number,
        isHoliday: week.is_holiday,
        captureOpen: now.getTime() < week.capture_closes_at.getTime(),
      },
      sectionOff: false,
      sections,
      section,
      weeks: await schoolWeeks(tx, week.school_year),
      students: [],
    };
    if (!section) return base;

    const students = await tx.query<{ id: string; first_name: string; last_name: string }>(
      `select st.id, st.first_name, st.last_name from public.students st
        where st.section_id = $1 and st.active
        order by st.created_at, st.last_name, st.first_name`,
      [section.id],
    );
    const windows = await tx.query<Record<string, unknown>>(
      `select w.id, w.student_id, w.week_id, wk.number as week_number, w.status, w.stage_variant,
              w.pdp_question, w.moment,
              (select count(*) from public.window_flags f
                where f.window_id = w.id and f.resolved_at is null) as open_flags
         from public.windows w
         join public.weeks wk on wk.id = w.week_id
         join public.students st on st.id = w.student_id
        where st.section_id = $1 and wk.school_year = $2`,
      [section.id, week.school_year],
    );
    // Replies the person may read (RLS: replies of the section's windows).
    const replied = new Set(
      (
        await tx.query<{ window_id: string }>(
          `select distinct r.window_id from public.replies r
             join public.windows w on w.id = r.window_id
             join public.students st on st.id = w.student_id
            where st.section_id = $1`,
          [section.id],
        )
      ).map((r) => r.window_id),
    );
    const markers = await tx.query<{ student_id: string | null; kind: string }>(
      `select m.student_id, m.kind from public.week_markers m
        where m.week_id = $1
          and (m.section_id = $2 or m.student_id in
               (select st.id from public.students st where st.section_id = $2))`,
      [week.id, section.id],
    );
    base.sectionOff = markers.some((m) => m.kind === "sin_clases_seccion");
    const absent = new Set(markers.filter((m) => m.kind === "ausente").map((m) => m.student_id));

    base.students = students.map((st) => {
      const mine = windows.filter((w) => w.student_id === st.id);
      const cur = mine.find((w) => w.week_id === week.id);
      return {
        id: st.id,
        firstName: st.first_name,
        shortName: studentShortName(st.first_name, st.last_name),
        delivered: mine
          .filter((w) => DELIVERED.has(w.status as WindowStatus) && w.moment != null)
          .map((w) => ({
            id: String(w.id),
            week: Number(w.week_number),
            pdp: (w.pdp_question as PdpQuestion | null) ?? null,
            variant: w.stage_variant === "dificil" ? ("dificil" as const) : ("ventana" as const),
            moment: String(w.moment),
            replied: replied.has(String(w.id)) || w.status === "respondido",
          }))
          .sort((a, b) => a.week - b.week),
        current: {
          windowId: cur ? String(cur.id) : null,
          status: (cur?.status as WindowStatus | undefined) ?? null,
          absent: absent.has(st.id),
          openFlags: cur ? Number(cur.open_flags) : 0,
        },
      };
    });
    return base;
  });
}

// ── Shaping (pure) ─────────────────────────────────────────────────────────────────────

/**
 * Where this week's window stands, as a state mark and the words for its accessible name.
 * Shapes fill as the work goes: sin momento → capturado → borrador → aprobada; a window with
 * an open observation is «por revisar». A hard week has its moment and no automatic draft.
 */
export function weekState(current: TelarCurrent): { state: TelarState; words: string } {
  const { status, absent, openFlags } = current;
  if (absent && (!status || status === "sin_momento"))
    return { state: "sin_momento", words: "Ausente esta semana" };
  switch (status) {
    case null:
    case "sin_momento":
      return { state: "sin_momento", words: "Sin momento" };
    case "descartado":
      return { state: "sin_momento", words: "Descartada" };
    case "capturado":
    case "transcrito":
      return { state: "capturado", words: "Momento capturado" };
    case "borrador":
      return { state: "borrador", words: "Borrador en preparación" };
    case "dificil":
      return { state: "capturado", words: "Semana difícil: lo escribe usted" };
    case "marcado":
      return { state: "por_revisar", words: "Por revisar: tiene una observación" };
    case "listo":
      return openFlags > 0
        ? { state: "por_revisar", words: "Por revisar: tiene una observación" }
        : { state: "borrador", words: "Borrador listo para aprobar" };
    case "fallido":
      return { state: "aprobado", words: "Aprobado · el envío no llegó" };
    case "aprobado":
    case "programado":
      return { state: "aprobado", words: "Aprobado" };
    default:
      return { state: "aprobado", words: "Entregado" };
  }
}

/** Where the telar's marks lead. */
export const telarHref = {
  student: (studentId: string) => `/docente/estudiante/${studentId}`,
  window: (studentId: string, week: number) => `/docente/estudiante/${studentId}#semana-${week}`,
  review: (sectionId: string, studentId: string, weekId: string) =>
    `/docente/revision?seccion=${sectionId}&v=${studentId}:${weekId}`,
  capture: (sectionId: string, studentId: string) =>
    `/docente/captura?seccion=${sectionId}&estudiante=${studentId}`,
};

/** A cell of a telar row, ready for the Loom (plain data, no React). */
export type TelarCell =
  | {
      week: number;
      kind: "knot";
      variant: "ventana" | "dificil";
      label: string;
      reply: boolean;
      href: string;
    }
  | { week: number; kind: "state"; state: TelarState; label: string; href?: string };

export interface TelarRow {
  id: string;
  label: string;
  href: string;
  note?: string;
  cells: TelarCell[];
  /** The four questions: has any delivered window touched it. */
  touched: Record<PdpQuestion, boolean>;
}

/**
 * The rows of the telar: a knot for each delivered window (labelled with its question and
 * moment), this week's state mark where the window is not delivered yet, and which of the
 * four questions the student's windows have touched. A reviewer's state marks lead to the
 * review of that window (or to the capture while it is open and the moment is missing); a
 * teacher's lead to the capture only.
 */
export function telarRows(
  data: Pick<TelarData, "students" | "section" | "week" | "sectionOff">,
  notes: ReadonlyMap<string, string> = new Map(),
): TelarRow[] {
  const section = data.section;
  if (!section) return [];
  const canReview = section.role !== "teacher";
  const showState = !data.week.isHoliday && !data.sectionOff;
  return data.students.map((s) => {
    const cells: TelarCell[] = s.delivered.map((w) => ({
      week: w.week,
      kind: "knot",
      variant: w.variant,
      label: [w.pdp ? PDP_LABEL[w.pdp] : null, w.moment].filter(Boolean).join(" · "),
      reply: w.replied,
      href: telarHref.window(s.id, w.week),
    }));
    if (showState && !cells.some((c) => c.week === data.week.number)) {
      const { state, words } = weekState(s.current);
      const missing = state === "sin_momento" && !s.current.absent;
      const href =
        missing && data.week.captureOpen
          ? telarHref.capture(section.id, s.id)
          : canReview
            ? telarHref.review(section.id, s.id, data.week.id)
            : undefined;
      cells.push({ week: data.week.number, kind: "state", state, label: words, href });
    }
    const touched = Object.fromEntries(
      PDP_QUESTIONS.map((q) => [q, s.delivered.some((w) => w.pdp === q)]),
    ) as Record<PdpQuestion, boolean>;
    return {
      id: s.id,
      label: s.shortName,
      href: telarHref.student(s.id),
      note: notes.get(s.id),
      cells,
      touched,
    };
  });
}

/**
 * For each of the four questions, the students whose delivered windows have not touched it
 * yet: whom and what the tutor has not looked at. Roster order, never ranked.
 */
export function untouched(
  students: readonly Pick<TelarStudent, "id" | "shortName" | "delivered">[],
): { question: PdpQuestion; label: string; students: { id: string; name: string }[] }[] {
  return PDP_QUESTIONS.map((q) => ({
    question: q,
    label: PDP_LABEL[q],
    students: students
      .filter((s) => !s.delivered.some((w) => w.pdp === q))
      .map((s) => ({ id: s.id, name: s.shortName })),
  }));
}

/** How many students' windows stand in each state this week, in the order the work goes. */
export function stateCounts(
  students: readonly Pick<TelarStudent, "current">[],
): Record<TelarState, number> {
  const out: Record<TelarState, number> = {
    sin_momento: 0,
    capturado: 0,
    borrador: 0,
    por_revisar: 0,
    aprobado: 0,
  };
  for (const s of students) out[weekState(s.current).state] += 1;
  return out;
}

/** One step of a counted path (src/components/viz/Steps `Step`, plain data). */
export interface CountStep {
  key: string;
  label: string;
  n: number;
  note?: string;
}

const MOMENT: ReadonlySet<ReviewState> = new Set([
  "en_borrador",
  "lista",
  "por_revisar",
  "la_escribe_usted",
  "aprobada",
  "aprobar_de_nuevo",
  "entregada",
]);
const DRAFTED: ReadonlySet<ReviewState> = new Set([
  "lista",
  "por_revisar",
  "aprobada",
  "aprobar_de_nuevo",
  "entregada",
]);
const PASSING: ReadonlySet<ReviewState> = new Set(["lista", "aprobada", "entregada"]);
const APPROVED: ReadonlySet<ReviewState> = new Set(["aprobada", "entregada"]);

/**
 * The Friday review's week as a staircase: of this week's windows (carried ones left out),
 * how many have a moment, a text (a draft, or the tutor's own words on a hard week), pass
 * the three checks, and are approved. Each step holds the next, so the bars only go down.
 */
export function reviewProgress(
  rows: readonly Pick<ReviewRow, "state" | "weekId" | "moment">[],
  weekId: string,
): CountStep[] {
  const week = rows.filter((r) => r.weekId === weekId);
  const count = (f: (r: (typeof week)[number]) => boolean) => week.filter(f).length;
  const flagged = count((r) => r.state === "por_revisar");
  const hard = count((r) => r.state === "la_escribe_usted");
  const preparing = count((r) => r.state === "en_borrador");
  const hardWritten = (r: (typeof week)[number]) =>
    r.state === "la_escribe_usted" && Boolean(r.moment);
  return [
    { key: "momento", label: "Con momento", n: count((r) => MOMENT.has(r.state)) },
    {
      key: "texto",
      label: "Con texto",
      n: count((r) => DRAFTED.has(r.state) || hardWritten(r)),
      note: preparing > 0 ? `${preparing} en preparación` : undefined,
    },
    {
      key: "controles",
      label: "Pasan los controles",
      n: count((r) => PASSING.has(r.state)),
      note: flagged > 0 ? `${flagged} por revisar` : undefined,
    },
    {
      key: "aprobadas",
      label: "Aprobados",
      n: count((r) => APPROVED.has(r.state)),
      note: hard > 0 ? `${hard} ${hard === 1 ? "lo" : "los"} escribe usted` : undefined,
    },
  ];
}

// ── One student's year (the telar's row, opened) ──────────────────────────────────────

export interface YearReply {
  id: string;
  guardianName: string;
  text: string | null;
  transcript: string | null;
  hasAudio: boolean;
  createdAt: string;
  acknowledgedAt: string | null;
}

export interface YearWindow extends TelarWindow {
  weekLabel: string;
  question: string | null;
  observedOn: string | null;
  replies: YearReply[];
}

export interface StudentYear {
  student: { id: string; firstName: string; shortName: string; stage: Stage };
  section: TelarSection;
  schoolYear: number;
  week: TelarData["week"];
  weeks: WeekRowLike[];
  windows: YearWindow[];
  current: TelarCurrent;
}

/**
 * One student of this person's sections, with the year's delivered windows (newest first),
 * the family's replies the person may read, and this week's state. Null for a student who
 * is not in one of their sections: the same answer as for an id that does not exist.
 */
export async function loadStudentYear(
  actor: StaffActor,
  studentId: string,
  now: Date,
): Promise<StudentYear | null> {
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) return null;
  return withActor(actor, async (tx) => {
    const week = await reviewWeek(tx, now);
    if (!week) return null;
    const st = await tx.maybeOne<{
      id: string;
      first_name: string;
      last_name: string;
      section_id: string;
    }>(
      `select st.id, st.first_name, st.last_name, st.section_id from public.students st
        where st.id = $1 and st.active and st.section_id in (select app.my_section_ids())`,
      [studentId],
    );
    if (!st) return null;
    const section = (await mySections(tx, actor, week.id)).find((s) => s.id === st.section_id);
    if (!section) return null;
    const rows = await tx.query<Record<string, unknown>>(
      `select w.id, w.week_id, w.status, w.stage_variant, w.pdp_question, w.moment, w.question,
              w.observed_on, wk.number as week_number, wk.ends_on,
              (select count(*) from public.window_flags f
                where f.window_id = w.id and f.resolved_at is null) as open_flags
         from public.windows w join public.weeks wk on wk.id = w.week_id
        where w.student_id = $1 and wk.school_year = $2
        order by wk.number desc`,
      [st.id, week.school_year],
    );
    const replies = await tx.query<Record<string, unknown>>(
      `select r.id, r.window_id, r.text, r.transcript, r.audio_path is not null as has_audio,
              r.created_at, r.acknowledged_at,
              coalesce(g.preferred_name, split_part(g.full_name, ' ', 1)) as guardian_name
         from public.replies r
         join public.windows w on w.id = r.window_id
         left join public.guardians g on g.id = r.guardian_id
        where w.student_id = $1
        order by r.created_at`,
      [st.id],
    );
    const absent = await tx.maybeOne(
      `select 1 from public.week_markers where student_id = $1 and week_id = $2 and kind = 'ausente'`,
      [st.id, week.id],
    );
    const cur = rows.find((r) => r.week_id === week.id);
    const windows: YearWindow[] = rows
      .filter((r) => DELIVERED.has(r.status as WindowStatus) && r.moment != null)
      .map((r) => {
        const mine = replies.filter((x) => x.window_id === r.id);
        return {
          id: String(r.id),
          week: Number(r.week_number),
          weekLabel: formatThreadLabel({
            number: Number(r.week_number),
            ends_on: day(r.ends_on),
          }),
          pdp: (r.pdp_question as PdpQuestion | null) ?? null,
          variant: r.stage_variant === "dificil" ? "dificil" : "ventana",
          moment: String(r.moment),
          question: (r.question as string | null) ?? null,
          observedOn: r.observed_on ? day(r.observed_on) : null,
          replied: mine.length > 0 || r.status === "respondido",
          replies: mine.map((x) => ({
            id: String(x.id),
            guardianName: String(x.guardian_name ?? ""),
            text: (x.text as string | null) ?? null,
            transcript: (x.transcript as string | null) ?? null,
            hasAudio: Boolean(x.has_audio),
            createdAt: iso(x.created_at),
            acknowledgedAt: x.acknowledged_at ? iso(x.acknowledged_at) : null,
          })),
        };
      });
    return {
      student: {
        id: st.id,
        firstName: st.first_name,
        shortName: studentShortName(st.first_name, st.last_name),
        stage: section.stage,
      },
      section,
      schoolYear: week.school_year,
      week: {
        id: week.id,
        number: week.number,
        isHoliday: week.is_holiday,
        captureOpen: now.getTime() < week.capture_closes_at.getTime(),
      },
      weeks: await schoolWeeks(tx, week.school_year),
      windows,
      current: {
        windowId: cur ? String(cur.id) : null,
        status: (cur?.status as WindowStatus | undefined) ?? null,
        absent: Boolean(absent),
        openFlags: cur ? Number(cur.open_flags) : 0,
      },
    };
  });
}

// ── Replies: the last delivered week (Respuestas) ─────────────────────────────────────

export interface ReplyWeek {
  weekNumber: number;
  weekLabel: string;
  delivered: number;
  replied: number;
  read: number;
}

/**
 * The most recent school week with windows delivered in this person's sections: how many
 * windows reached a family, on how many a family replied, and on how many every reply has
 * been read. Counts only. Null before the first delivery.
 */
export async function loadReplyWeek(actor: StaffActor, now: Date): Promise<ReplyWeek | null> {
  return withActor(actor, async (tx) => {
    const latest = await tx.maybeOne<{ id: string; number: number; ends_on: unknown }>(
      `select wk.id, wk.number, wk.ends_on from public.windows w
         join public.weeks wk on wk.id = w.week_id
         join public.students st on st.id = w.student_id
        where w.status in ('entregado', 'abierto', 'respondido')
          and st.section_id in (select app.my_section_ids())
          and wk.starts_on <= $1::date
        order by wk.starts_on desc limit 1`,
      [limaDateKey(now)],
    );
    if (!latest) return null;
    const rows = await tx.query<{ replies: number; unread: number; status: string }>(
      `select w.status,
              (select count(*) from public.replies r where r.window_id = w.id) as replies,
              (select count(*) from public.replies r
                where r.window_id = w.id and r.acknowledged_at is null) as unread
         from public.windows w
         join public.students st on st.id = w.student_id
        where w.week_id = $1 and w.status in ('entregado', 'abierto', 'respondido')
          and st.section_id in (select app.my_section_ids())`,
      [latest.id],
    );
    return replyWeekCounts(
      Number(latest.number),
      formatThreadLabel({ number: Number(latest.number), ends_on: day(latest.ends_on) }),
      rows.map((r) => ({ replies: Number(r.replies), unread: Number(r.unread) })),
    );
  });
}

/** The counts of `loadReplyWeek`, from one row per delivered window. */
export function replyWeekCounts(
  weekNumber: number,
  weekLabel: string,
  windows: readonly { replies: number; unread: number }[],
): ReplyWeek {
  return {
    weekNumber,
    weekLabel,
    delivered: windows.length,
    replied: windows.filter((w) => w.replies > 0).length,
    read: windows.filter((w) => w.replies > 0 && w.unread === 0).length,
  };
}

// ── Students who write (Estudiantes) ──────────────────────────────────────────────────

/**
 * This week for the Global Secondary students with an account in the sections this person
 * tutors: how many received a code, wrote, sent it to tutoría, and have their window
 * approved. Counts only.
 */
export async function loadAuthorWeek(actor: StaffActor, now: Date): Promise<CountStep[] | null> {
  return withActor(actor, async (tx) => {
    const week = await reviewWeek(tx, now);
    if (!week) return null;
    const rows = await tx.query<{
      coded: boolean;
      wrote: boolean;
      sent: boolean;
      approved: boolean;
    }>(
      `select
         exists (select 1 from public.student_class_codes c
                  where c.student_id = st.id and c.created_at >= $2::date) as coded,
         exists (select 1 from public.student_submissions s
                  where s.student_id = st.id and s.week_id = $1) as wrote,
         exists (select 1 from public.student_submissions s
                  where s.student_id = st.id and s.week_id = $1
                    and s.status in ('enviado', 'usado')) as sent,
         exists (select 1 from public.windows w
                  where w.student_id = st.id and w.week_id = $1
                    and w.status in ('aprobado', 'programado', 'entregado', 'abierto', 'respondido')) as approved
         from public.students st
        where st.id in (select app.my_tutored_author_ids())`,
      [week.id, week.starts_on],
    );
    return authorSteps(rows);
  });
}

/** The steps of `loadAuthorWeek` from one row per author. */
export function authorSteps(
  rows: readonly { coded: boolean; wrote: boolean; sent: boolean; approved: boolean }[],
): CountStep[] {
  return [
    // Writing needs a code, so whoever wrote this week entered with one (perhaps given the
    // week before, if the session was still open).
    {
      key: "codigo",
      label: "Entraron con código",
      n: rows.filter((r) => r.coded || r.wrote).length,
    },
    { key: "escribio", label: "Escribieron", n: rows.filter((r) => r.wrote).length },
    { key: "enviado", label: "Enviaron a tutoría", n: rows.filter((r) => r.sent).length },
    { key: "aprobada", label: "Momento aprobado", n: rows.filter((r) => r.approved).length },
  ];
}
