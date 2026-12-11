import { withActor, type Actor, type Tx } from "@/lib/db";
import type {
  BehindKind,
  PdpQuestion,
  Stage,
  StageVariant,
  WindowCheck,
  WindowStatus,
} from "@/lib/domain/enums";
import type { TutorTitle } from "@/lib/family/addressing";
import { ageOn, formatAge, formatWeekLabel, limaDateKey, studentShortName } from "@/lib/format";
import { getMediaStore } from "@/lib/ports";

import { LIST_CHECKS, type ListCheck } from "./checks";
import { countRows } from "./rows";
import { isPastSend, reviewWeek } from "./schedule";
import type {
  CheckState,
  LateSection,
  ReviewData,
  ReviewRow,
  ReviewSectionOption,
  ReviewState,
} from "./types";

type StaffActor = Extract<Actor, { kind: "staff" }>;

const iso = (v: unknown): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString();
const day = (v: unknown): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);

/** Sections this staff member reviews this week: as tutor, or as the delegated coordinator. */
export async function reviewSections(
  tx: Tx,
  actor: StaffActor,
  weekId: string,
): Promise<ReviewSectionOption[]> {
  const rows = await tx.query<{ id: string; name: string; stage: Stage; capacity: string }>(
    `select s.id, s.name, s.stage, 'tutor' as capacity from public.sections s
      where s.tutor_staff_id = $1
     union
     select s.id, s.name, s.stage, 'delegate' from public.approval_delegations d
       join public.sections s on s.id = d.section_id
      where d.delegate_staff_id = $1 and d.week_id = $2 and d.revoked_at is null
        and s.tutor_staff_id is distinct from $1
     order by 2`,
    [actor.id, weekId],
  );
  return rows.map((r) => ({ ...r, capacity: r.capacity === "delegate" ? "delegate" : "tutor" }));
}

function stateOf(r: {
  status: WindowStatus;
  stage_variant: StageVariant;
  open_flags: number;
  ever_approved: boolean;
  absent: boolean;
}): ReviewState {
  if (r.absent && r.status === "sin_momento") return "ausente";
  switch (r.status) {
    case "sin_momento":
      return "sin_momento";
    case "capturado":
    case "transcrito":
      return "en_borrador";
    case "borrador":
      return r.ever_approved ? "aprobar_de_nuevo" : "en_borrador";
    case "marcado":
      return "por_revisar";
    case "listo":
      if (r.open_flags > 0) return "por_revisar";
      return r.ever_approved ? "aprobar_de_nuevo" : "lista";
    case "dificil":
      return r.ever_approved ? "aprobar_de_nuevo" : "la_escribe_usted";
    case "aprobado":
    case "programado":
    case "fallido":
      return "aprobada";
    case "descartado":
      return "descartada";
    default:
      return "entregada";
  }
}

/**
 * Everything the review screen shows for one section and week, read under the tutor's own
 * identity (RLS decides). Media URLs are minted only after the row was read this way.
 */
export async function loadReview(
  actor: StaffActor,
  options: { sectionId?: string | null; now: Date },
): Promise<ReviewData | null> {
  const { now } = options;
  return withActor(actor, async (tx) => {
    const week = await reviewWeek(tx, now);
    if (!week) return null;
    const sections = await reviewSections(tx, actor, week.id);
    const section = sections.find((s) => s.id === options.sectionId) ?? sections[0] ?? null;

    let late: LateSection[] | null = null;
    if (actor.role === "coordinator") {
      const rows = await tx.query<Record<string, unknown>>(
        "select * from app.review_late_sections($1)",
        [week.id],
      );
      late = isPastSend(week, now)
        ? rows.map((r) => ({
            sectionId: String(r.section_id),
            sectionName: String(r.section_name),
            tutorName: (r.tutor_name as string | null) ?? null,
            pending: Number(r.pending),
            flagged: Number(r.flagged),
            hard: Number(r.hard),
            approved: Number(r.approved),
            delegated: Boolean(r.delegated),
          }))
        : [];
    }

    const base: ReviewData = {
      now: now.toISOString(),
      week: {
        id: week.id,
        number: week.number,
        label: formatWeekLabel(week),
        sendAt: week.send_at.toISOString(),
        captureClosesAt: week.capture_closes_at.toISOString(),
        isHoliday: week.is_holiday,
        holidayLabel: week.holiday_label,
        pastSend: isPastSend(week, now),
      },
      sections,
      section,
      tutorName: null,
      enrolled: 0,
      rows: [],
      counts: { ready: 0, flagged: 0, hard: 0, approved: 0, pending: 0 },
      late,
    };
    if (!section) return base;

    const tutor = await tx.maybeOne<{ display_name: string; tutor_title: TutorTitle }>(
      `select st.display_name, s.tutor_title
         from public.sections s join public.staff st on st.id = s.tutor_staff_id
        where s.id = $1`,
      [section.id],
    );
    base.tutorName = tutor?.display_name ?? null;
    base.tutorTitle = tutor?.tutor_title ?? null;

    const students = await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      birth_date: unknown;
    }>(
      `select id, first_name, last_name, birth_date from public.students
        where section_id = $1 and active order by created_at, last_name, first_name`,
      [section.id],
    );
    base.enrolled = students.length;
    const roster = new Map(students.map((s) => [s.id, s]));
    const ids = students.map((s) => s.id);
    if (ids.length === 0) return base;

    // This week's windows, plus earlier ones still waiting for a person (rolled to Monday).
    const windows = await tx.query<Record<string, unknown>>(
      `select w.*, wk.number as week_number, wk.send_at as week_send_at,
              app.window_content_hash(w) as hash,
              exists (select 1 from public.approvals a where a.window_id = w.id) as ever_approved,
              (select count(*) from public.window_flags f
                where f.window_id = w.id and f.resolved_at is null)::int as open_flags,
              au.display_name as author_name
         from public.windows w
         join public.weeks wk on wk.id = w.week_id
         left join public.staff au on au.id = w.author_staff_id
        where w.student_id = any($1::uuid[])
          and (w.week_id = $2
               or (wk.starts_on < $3::date and wk.send_at < $4
                   and w.status in ('borrador', 'marcado', 'listo', 'dificil')))
        order by wk.starts_on`,
      [ids, week.id, week.starts_on, now],
    );
    const windowIds = windows.map((w) => String(w.id));

    const [behind, flags, approvals, captures, markers, referrals, requests, goals, declines] =
      await Promise.all([
        tx.query<{
          window_id: string;
          position: number;
          kind: BehindKind;
          label: string;
          text: string;
        }>(
          `select window_id, position, kind, label, text from public.window_behind
            where window_id = any($1::uuid[]) order by position`,
          [windowIds],
        ),
        tx.query<{
          id: string;
          window_id: string;
          check: WindowCheck;
          message: string;
          suggestion: string | null;
        }>(
          `select id, window_id, "check", message, suggestion from public.window_flags
            where window_id = any($1::uuid[]) and resolved_at is null order by created_at`,
          [windowIds],
        ),
        tx.query<{ window_id: string; approved_at: unknown; bulk: boolean; by: string }>(
          `select distinct on (a.window_id) a.window_id, a.approved_at, a.bulk, s.display_name as by
             from public.approvals a join public.staff s on s.id = a.approved_by
            where a.window_id = any($1::uuid[]) order by a.window_id, a.approved_at desc`,
          [windowIds],
        ),
        tx.query<{ id: string; transcript: string | null; audio_seconds: unknown }>(
          `select c.id, c.transcript, c.audio_seconds from public.captures c
            where c.id in (select capture_id from public.windows where id = any($1::uuid[]))`,
          [windowIds],
        ),
        tx.query<{ student_id: string }>(
          `select student_id from public.week_markers
            where week_id = $1 and kind = 'ausente' and student_id = any($2::uuid[])`,
          [week.id, ids],
        ),
        tx.query<{ window_id: string; created_at: unknown; acknowledged_at: unknown }>(
          `select window_id, created_at, acknowledged_at from public.psychology_referrals
            where window_id = any($1::uuid[]) order by created_at desc`,
          [windowIds],
        ),
        tx.query<{ window_id: string }>(
          `select window_id from public.review_requests
            where window_id = any($1::uuid[]) and kind = 'regrabar' and resolved_at is null`,
          [windowIds],
        ),
        tx.query<{ id: string; student_id: string; question: PdpQuestion; text: string }>(
          `select id, student_id, question, text from public.mapa_goals
            where student_id = any($1::uuid[]) order by created_at`,
          [ids],
        ),
        tx.query<{ student_id: string; tutor_may_send_line: boolean }>(
          `select student_id, tutor_may_send_line from public.student_submissions
            where week_id = $1 and student_id = any($2::uuid[]) and declined_at is not null`,
          [week.id, ids],
        ),
      ]);

    const by = <T extends { window_id: string }>(list: T[]) => {
      const m = new Map<string, T[]>();
      for (const x of list) m.set(x.window_id, [...(m.get(x.window_id) ?? []), x]);
      return m;
    };
    const behindBy = by(behind);
    const flagsBy = by(flags);
    const approvalBy = new Map(approvals.map((a) => [a.window_id, a]));
    const captureBy = new Map(captures.map((c) => [c.id, c]));
    const absent = new Set(markers.map((m) => m.student_id));
    const referralBy = new Map<string, (typeof referrals)[number]>();
    for (const r of referrals) if (!referralBy.has(r.window_id)) referralBy.set(r.window_id, r);
    const rerecord = new Set(requests.map((r) => r.window_id));
    const declined = new Map(
      declines.map((d) => [
        d.student_id,
        { declined: true as const, tutorMaySendLine: d.tutor_may_send_line },
      ]),
    );
    const goalsBy = new Map<string, typeof goals>();
    for (const g of goals) goalsBy.set(g.student_id, [...(goalsBy.get(g.student_id) ?? []), g]);

    const media = getMediaStore();
    const today = limaDateKey(now);
    const rows: ReviewRow[] = windows.map((w) => {
      const student = roster.get(String(w.student_id))!;
      const id = String(w.id);
      const status = w.status as WindowStatus;
      const stageVariant = w.stage_variant as StageVariant;
      const openFlags = flagsBy.get(id) ?? [];
      const hasContent = Boolean(w.moment);
      const checks = Object.fromEntries(
        LIST_CHECKS.map((c): [ListCheck, CheckState] => [
          c,
          stageVariant === "dificil" || !hasContent
            ? "na"
            : openFlags.some((f) => f.check === c)
              ? "fail"
              : "pass",
        ]),
      ) as Record<ListCheck, CheckState>;
      const capture = w.capture_id ? captureBy.get(String(w.capture_id)) : undefined;
      const approval = approvalBy.get(id);
      const referral = referralBy.get(id);
      const birth = day(student.birth_date);
      const weekId = String(w.week_id);
      return {
        windowId: id,
        studentId: student.id,
        weekId,
        weekNumber: Number(w.week_number),
        carried: weekId !== week.id,
        firstName: student.first_name,
        shortName: studentShortName(student.first_name, student.last_name),
        age: birth ? formatAge(ageOn(birth, today)) : null,
        sectionName: section.name,
        stage: section.stage,
        stageVariant,
        status,
        state: stateOf({
          status,
          stage_variant: stageVariant,
          open_flags: Number(w.open_flags),
          ever_approved: Boolean(w.ever_approved),
          absent: absent.has(student.id),
        }),
        draftedBy: (w.drafted_by as ReviewRow["draftedBy"]) ?? null,
        moment: (w.moment as string | null) ?? null,
        contextLine: (w.context_line as string | null) ?? null,
        childWords: (w.child_words as string | null) ?? null,
        childAgreed: Boolean(w.child_agreed_to_share),
        question: (w.question as string | null) ?? null,
        guidance: (w.question_guidance as string | null) ?? null,
        tutorLine: (w.tutor_line as string | null) ?? null,
        observedOn: day(w.observed_on),
        authorName: (w.author_name as string | null) ?? null,
        photo: w.photo_path
          ? { url: media.signedUrl(String(w.photo_path), { now }), alt: String(w.photo_alt ?? "") }
          : null,
        drawing: w.drawing_path
          ? {
              url: media.signedUrl(String(w.drawing_path), { now }),
              alt: String(w.drawing_alt ?? ""),
            }
          : null,
        childAudio: w.child_audio_path
          ? {
              url: media.signedUrl(String(w.child_audio_path), { now }),
              seconds: Number(w.child_audio_seconds ?? 0),
            }
          : null,
        transcript: capture?.transcript ?? null,
        captureSeconds: capture?.audio_seconds != null ? Number(capture.audio_seconds) : null,
        behind: (behindBy.get(id) ?? []).map((b) => ({
          position: Number(b.position),
          kind: b.kind,
          label: b.label,
          text: b.text,
        })),
        flags: openFlags.map((f) => ({
          id: f.id,
          check: f.check,
          message: f.message,
          suggestion: f.suggestion,
        })),
        checks,
        hash: String(w.hash),
        approval:
          approval && ["aprobado", "programado", "fallido"].includes(status)
            ? { at: iso(approval.approved_at)!, by: approval.by, bulk: approval.bulk }
            : null,
        scheduledFor: iso(w.scheduled_for),
        referral: referral
          ? { at: iso(referral.created_at)!, acknowledged: referral.acknowledged_at != null }
          : null,
        rerecordRequested: rerecord.has(id),
        studentChoice: weekId === week.id ? (declined.get(student.id) ?? null) : null,
        goals: (goalsBy.get(student.id) ?? []).map((g) => ({
          id: g.id,
          question: g.question,
          text: g.text,
        })),
        discardReason: (w.withdrawn_reason as string | null) ?? null,
      };
    });

    // Students without a window row at all this week still appear: "sin momento".
    const present = new Set(rows.filter((r) => !r.carried).map((r) => r.studentId));
    for (const s of students) {
      if (present.has(s.id)) continue;
      rows.push({
        ...emptyRow(s, section, week.id, week.number, absent.has(s.id), today),
        studentChoice: declined.get(s.id) ?? null,
      });
    }
    const order = new Map(students.map((s, i) => [s.id, i]));
    rows.sort(
      (a, b) =>
        Number(b.carried) - Number(a.carried) ||
        order.get(a.studentId)! - order.get(b.studentId)! ||
        a.weekNumber - b.weekNumber,
    );

    base.rows = rows;
    base.counts = countRows(rows);
    return base;
  });
}

function emptyRow(
  s: { id: string; first_name: string; last_name: string; birth_date: unknown },
  section: ReviewSectionOption,
  weekId: string,
  weekNumber: number,
  absent: boolean,
  today: string,
): ReviewRow {
  const birth = day(s.birth_date);
  return {
    windowId: "",
    studentId: s.id,
    weekId,
    weekNumber,
    carried: false,
    firstName: s.first_name,
    shortName: studentShortName(s.first_name, s.last_name),
    age: birth ? formatAge(ageOn(birth, today)) : null,
    sectionName: section.name,
    stage: section.stage,
    stageVariant: section.stage,
    status: "sin_momento",
    state: absent ? "ausente" : "sin_momento",
    draftedBy: null,
    moment: null,
    contextLine: null,
    childWords: null,
    childAgreed: false,
    question: null,
    guidance: null,
    tutorLine: null,
    observedOn: null,
    authorName: null,
    photo: null,
    drawing: null,
    childAudio: null,
    transcript: null,
    captureSeconds: null,
    behind: [],
    flags: [],
    checks: { hecho_concreto: "na", aprendizaje_vinculado: "na", pregunta_abierta: "na" },
    hash: "",
    approval: null,
    scheduledFor: null,
    referral: null,
    rerecordRequested: false,
    studentChoice: null,
    goals: [],
    discardReason: null,
  };
}

export { bulkEligible, countRows } from "./rows";
