import { withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { studentShortName } from "@/lib/format";
import { dueAt } from "@/lib/replies/promise";

import { isPastSend, reviewWeek } from "./schedule";

/**
 * The tutor's panel (E12-01, D03): my section this week. Read under the tutor's identity:
 * coverage (0006) and equity gaps (0800, app.equity_gaps) come from security-definer reports
 * scoped to the caller's sections; the rest from tables RLS already limits to their sections.
 */
type StaffActor = Extract<Actor, { kind: "staff" }>;

/** Where one student's window stands this week, in the panel's three words (D03). */
export type CoverageMark = "lista" | "borrador" | "dificil" | "falta" | "ausente";

export interface PanelStudent {
  studentId: string;
  shortName: string;
  initials: string;
  mark: CoverageMark;
}

export interface PanelData {
  now: string;
  week: {
    id: string;
    number: number;
    captureClosesAt: string;
    sendAt: string;
    captureOpen: boolean;
    pastSend: boolean;
    isHoliday: boolean;
  };
  sections: { id: string; name: string; stage: Stage }[];
  section: { id: string; name: string; stage: Stage } | null;
  coverage: {
    enrolled: number;
    withMoment: number;
    approved: number;
    flagged: number;
    hard: number;
  } | null;
  students: PanelStudent[];
  replies: { waiting: number; firstDueAt: string | null; overdue: number };
  gaps: { studentId: string; name: string; weeksWithout: number }[];
  failures: {
    windowId: string;
    studentName: string;
    channel: "whatsapp" | "email";
    at: string;
    weekNumber: number;
  }[];
  delegations: { id: string; delegateName: string; grantedAt: string; mine: boolean }[];
  coordinators: { id: string; name: string }[];
  canDelegate: boolean;
}

const WITH_DRAFT = new Set([
  "listo",
  "marcado",
  "aprobado",
  "programado",
  "entregado",
  "abierto",
  "respondido",
]);
const IN_PROGRESS = new Set(["capturado", "transcrito", "borrador"]);

export function markOf(status: string | null, absent: boolean): CoverageMark {
  if (absent && (!status || status === "sin_momento")) return "ausente";
  if (!status || status === "sin_momento" || status === "descartado") return "falta";
  if (status === "dificil") return "dificil";
  if (WITH_DRAFT.has(status)) return "lista";
  if (IN_PROGRESS.has(status)) return "borrador";
  return "falta";
}

const iso = (v: unknown) => (v instanceof Date ? v : new Date(String(v))).toISOString();

async function panelSections(tx: Tx, actor: StaffActor, weekId: string) {
  // Own sections as tutor, then any delegated to this person for the week.
  return tx.query<{ id: string; name: string; stage: Stage }>(
    `select s.id, s.name, s.stage from public.sections s
      where s.tutor_staff_id = $1
         or s.id in (select d.section_id from public.approval_delegations d
                      where d.delegate_staff_id = $1 and d.week_id = $2 and d.revoked_at is null)
      order by s.name`,
    [actor.id, weekId],
  );
}

export async function loadPanel(
  actor: StaffActor,
  options: { sectionId?: string | null; now: Date },
): Promise<PanelData | null> {
  const { now } = options;
  return withActor(actor, async (tx) => {
    const week = await reviewWeek(tx, now);
    if (!week) return null;
    const sections = await panelSections(tx, actor, week.id);
    const section = sections.find((s) => s.id === options.sectionId) ?? sections[0] ?? null;
    const base: PanelData = {
      now: now.toISOString(),
      week: {
        id: week.id,
        number: week.number,
        captureClosesAt: week.capture_closes_at.toISOString(),
        sendAt: week.send_at.toISOString(),
        captureOpen: now.getTime() < week.capture_closes_at.getTime(),
        pastSend: isPastSend(week, now),
        isHoliday: week.is_holiday,
      },
      sections,
      section,
      coverage: null,
      students: [],
      replies: { waiting: 0, firstDueAt: null, overdue: 0 },
      gaps: [],
      failures: [],
      delegations: [],
      coordinators: [],
      canDelegate: false,
    };
    if (!section) return base;

    const coverage = (
      await tx.query<Record<string, unknown>>(
        "select * from app.week_coverage($1) where section_id = $2",
        [week.id, section.id],
      )
    )[0];
    base.coverage = coverage
      ? {
          enrolled: Number(coverage.enrolled),
          withMoment: Number(coverage.with_moment),
          approved: Number(coverage.approved),
          flagged: Number(coverage.flagged),
          hard: Number(coverage.hard),
        }
      : null;

    const students = await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      status: string | null;
      absent: boolean;
    }>(
      `select st.id, st.first_name, st.last_name, w.status,
              exists (select 1 from public.week_markers m
                       where m.student_id = st.id and m.week_id = $2 and m.kind = 'ausente') as absent
         from public.students st
         left join public.windows w on w.student_id = st.id and w.week_id = $2
        where st.section_id = $1 and st.active
        order by st.created_at, st.last_name, st.first_name`,
      [section.id, week.id],
    );
    base.students = students.map((s) => ({
      studentId: s.id,
      shortName: studentShortName(s.first_name, s.last_name),
      initials: `${s.first_name.charAt(0)}${s.last_name.charAt(0)}`.toLocaleUpperCase("es-PE"),
      mark: markOf(s.status, Boolean(s.absent)),
    }));

    const waiting = await tx.query<{ created_at: unknown }>(
      `select r.created_at from public.replies r
         join public.windows w on w.id = r.window_id
         join public.students st on st.id = w.student_id
        where st.section_id = $1 and r.acknowledged_at is null
        order by r.created_at`,
      [section.id],
    );
    const dues = waiting.map((r) => dueAt(new Date(iso(r.created_at))));
    base.replies = {
      waiting: dues.length,
      firstDueAt: dues[0]?.toISOString() ?? null,
      overdue: dues.filter((d) => d.getTime() < now.getTime()).length,
    };

    if (actor.role === "tutor" || actor.role === "teacher" || actor.role === "coordinator") {
      // app.equity_gaps: the same definition as the capture screen and the dashboard; names
      // only where SECURITY_MODEL allows (own sections; a coordinator's stages).
      const gaps = await tx.query<{
        student_id: string | null;
        display_name: string | null;
        section_name: string;
        weeks_without: number;
      }>("select * from app.equity_gaps($1, 2, $2)", [week.id, now]);
      base.gaps = gaps
        .filter(
          (g): g is typeof g & { student_id: string; display_name: string } =>
            g.section_name === section.name && g.student_id !== null && g.display_name !== null,
        )
        .map((g) => ({
          studentId: g.student_id,
          name: g.display_name,
          weeksWithout: Number(g.weeks_without),
        }));
    }

    // Failed deliveries of the last two weeks. Only the student and channel: never a number.
    const failures = await tx.query<Record<string, unknown>>(
      `select distinct on (d.window_id, d.channel) d.window_id, d.channel, d.updated_at, d.status,
              st.first_name, st.last_name, wk.number
         from public.deliveries d
         join public.windows w on w.id = d.window_id
         join public.weeks wk on wk.id = w.week_id
         join public.students st on st.id = w.student_id
        where st.section_id = $1 and wk.starts_on >= ($2::date - 7)
        order by d.window_id, d.channel, d.attempt desc`,
      [section.id, week.starts_on],
    );
    base.failures = failures
      .filter((f) => f.status === "fallido")
      .map((f) => ({
        windowId: String(f.window_id),
        studentName: studentShortName(String(f.first_name), String(f.last_name)),
        channel: f.channel as "whatsapp" | "email",
        at: iso(f.updated_at),
        weekNumber: Number(f.number),
      }));

    const delegations = await tx.query<Record<string, unknown>>(
      `select d.id, d.granted_at, d.granted_by, s.display_name
         from public.approval_delegations d
         join public.staff s on s.id = d.delegate_staff_id
        where d.section_id = $1 and d.week_id = $2 and d.revoked_at is null
        order by d.granted_at`,
      [section.id, week.id],
    );
    base.delegations = delegations.map((d) => ({
      id: String(d.id),
      delegateName: String(d.display_name),
      grantedAt: iso(d.granted_at),
      mine: d.granted_by === actor.id,
    }));

    const isTutor = await tx.maybeOne(
      "select 1 from public.sections where id = $1 and tutor_staff_id = $2",
      [section.id, actor.id],
    );
    base.canDelegate = Boolean(isTutor);
    if (base.canDelegate) {
      base.coordinators = await tx.query<{ id: string; name: string }>(
        `select id, display_name as name from public.staff
          where role = 'coordinator' and active order by display_name`,
      );
    }
    return base;
  });
}
