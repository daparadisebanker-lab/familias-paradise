import "server-only";

import { loadSectionDay } from "@/lib/academics/attendance";
import { bimesterOfWeek, type Bimester } from "@/lib/academics/bimesters";
import { loadEvents, type CalendarEvent } from "@/lib/academics/events";
import type { DayKind } from "@/lib/academics/school-days";
import { loadStaffConversations } from "@/lib/conversations/store";
import { withActor, type Actor } from "@/lib/db";
import { limaDateKey } from "@/lib/format";
import { loadInbox } from "@/lib/replies/inbox";
import { promiseState } from "@/lib/replies/promise";

import { loadTelar, stateCounts, weekState, type TelarData, type TelarState } from "./figures";
import { loadPanel } from "./panel";
import { isPastSend, reviewWeek } from "./schedule";

type StaffActor = Extract<Actor, { kind: "staff" }>;

/**
 * Everything the teacher's home (`/docente`, «La semana») says, read as the teacher: every
 * figure comes from an existing loader under the actor (`withActor`, so row-level security
 * decides) plus one count of the section's learning records, also under the actor. Plain
 * data; the order and the words come from `planWeek` (week-plan.ts, pure and unit tested).
 */
export interface WeekHomeData {
  now: string;
  today: string;
  week: {
    number: number;
    isHoliday: boolean;
    captureClosesAt: string;
    sendAt: string;
    captureOpen: boolean;
    pastSend: boolean;
  } | null;
  sections: TelarData["sections"];
  section: TelarData["section"];
  sectionOff: boolean;
  /** This week's Momentos of the section, by state (the telar's «Hoy» column). */
  states: Record<TelarState, number> | null;
  enrolled: number;
  absent: number;
  /** Short names of the students without a moment this week (not absent), roster order. */
  missing: { id: string; name: string }[];
  delivered: number;
  attendance: {
    kind: DayKind;
    total: number;
    recorded: number;
    late: number;
    absent: number;
    lastAt: string | null;
  } | null;
  replies: { waiting: number; overdue: number; dueSoon: number; talks: number };
  /** Conversations (SW-06): families waiting for the school, and reviews asked of this person. */
  messages: { waiting: number; overdue: number; dueSoon: number; reviews: number };
  /** Students two weeks or more without a Momento (tutor only: app.equity_gaps). */
  gaps: { studentId: string; name: string; weeksWithout: number }[];
  learning: {
    bimester: Bimester;
    evidence: number;
    lastEvidenceOn: string | null;
    withResult: number;
  } | null;
  next: CalendarEvent | null;
  upcoming: number;
}

export async function loadWeekHome(
  actor: StaffActor,
  options: { sectionId?: string | null; now: Date },
): Promise<WeekHomeData> {
  const { now } = options;
  const today = limaDateKey(now);
  const [telar, inbox, schedule, talks] = await Promise.all([
    loadTelar(actor, { sectionId: options.sectionId ?? null, now }),
    loadInbox(actor, now),
    withActor(actor, (tx) => reviewWeek(tx, now)),
    loadStaffConversations(actor),
  ]);
  const section = telar?.section ?? null;
  const replies = {
    waiting: inbox.waiting.length,
    overdue: inbox.waiting.filter((r) => r.promise.kind === "overdue").length,
    dueSoon: inbox.waiting.filter((r) => r.promise.kind === "due_soon").length,
    talks: inbox.conversations.waiting.length,
  };
  const owed = talks.filter((c) => c.open && !c.review && c.waitingOn === "colegio");
  const promises = owed.map((c) => promiseState(c.waitingSince!, false, now).kind);
  const messages = {
    waiting: owed.length,
    overdue: promises.filter((k) => k === "overdue").length,
    dueSoon: promises.filter((k) => k === "due_soon").length,
    reviews: talks.filter((c) => c.open && c.review).length,
  };
  const base: WeekHomeData = {
    now: now.toISOString(),
    today,
    week: schedule
      ? {
          number: schedule.number,
          isHoliday: schedule.is_holiday,
          captureClosesAt: schedule.capture_closes_at.toISOString(),
          sendAt: schedule.send_at.toISOString(),
          captureOpen: now.getTime() < schedule.capture_closes_at.getTime(),
          pastSend: isPastSend(schedule, now),
        }
      : null,
    sections: telar?.sections ?? [],
    section,
    sectionOff: telar?.sectionOff ?? false,
    states: null,
    enrolled: 0,
    absent: 0,
    missing: [],
    delivered: 0,
    attendance: null,
    replies,
    messages,
    gaps: [],
    learning: null,
    next: null,
    upcoming: 0,
  };
  if (!telar || !section) return base;

  const students = telar.students;
  base.states = stateCounts(students);
  base.enrolled = students.length;
  base.absent = students.filter((s) => s.current.absent).length;
  base.missing = students
    .filter((s) => !s.current.absent && weekState(s.current).words === "Sin momento")
    .map((s) => ({ id: s.id, name: s.shortName }));
  base.delivered = students.reduce((n, s) => n + s.delivered.length, 0);

  const [day, events, panel, learning] = await Promise.all([
    loadSectionDay(actor, section.id, today),
    loadEvents(actor, { from: today, sectionId: section.id, limit: 20 }),
    section.role === "teacher"
      ? Promise.resolve(null)
      : loadPanel(actor, { sectionId: section.id, now }),
    sectionLearning(actor, section.id, telar.week.number),
  ]);
  if (day) {
    const recorded = day.students.filter((s) => s.status);
    base.attendance = {
      kind: day.kind,
      total: day.students.length,
      recorded: recorded.length,
      late: recorded.filter((s) => s.status === "tardanza").length,
      absent: recorded.filter((s) => s.status === "falta" || s.status === "falta_justificada")
        .length,
      lastAt: day.lastRecorded ? day.lastRecorded.at.toISOString() : null,
    };
  }
  base.next = events[0] ?? null;
  base.upcoming = events.length;
  if (panel?.section?.id === section.id) base.gaps = panel.gaps;
  base.learning = learning;
  return base;
}

/**
 * This bimester's learning records of one section, as the teacher may read them (RLS:
 * learning_evidence and learning_results of the section's students): how many evidence
 * entries, the day of the newest, and how many students have at least one bimester result.
 * Counts only; no student is compared with another.
 */
async function sectionLearning(
  actor: StaffActor,
  sectionId: string,
  weekNumber: number,
): Promise<WeekHomeData["learning"]> {
  const bimester = bimesterOfWeek(weekNumber);
  return withActor(actor, async (tx) => {
    const ev = await tx.maybeOne<{ n: number | string; last: string | Date | null }>(
      `select count(*) as n, max(e.observed_on) as last
         from public.learning_evidence e
         join public.students st on st.id = e.student_id
        where st.section_id = $1 and st.active and e.bimester = $2`,
      [sectionId, bimester],
    );
    const rs = await tx.maybeOne<{ n: number | string }>(
      `select count(distinct r.student_id) as n
         from public.learning_results r
         join public.students st on st.id = r.student_id
        where st.section_id = $1 and st.active and r.bimester = $2`,
      [sectionId, bimester],
    );
    const last = ev?.last ?? null;
    return {
      bimester,
      evidence: Number(ev?.n ?? 0),
      lastEvidenceOn: last
        ? last instanceof Date
          ? last.toISOString().slice(0, 10)
          : String(last)
        : null,
      withResult: Number(rs?.n ?? 0),
    };
  });
}
