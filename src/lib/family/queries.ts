import "server-only";

import type { Actor, Tx } from "@/lib/db";
import { withActor } from "@/lib/db";
import type { BehindKind, PdpQuestion, Stage, StageVariant } from "@/lib/domain/enums";
import { PDP_QUESTIONS } from "@/lib/domain/enums";
import { ageOn } from "@/lib/format";

import type { Pronoun, TutorTitle } from "./addressing";
import { familyMediaUrl, imageSrcSet } from "./media";
import { nextArrival, weekAt, type WeekInfo } from "./week";

/**
 * Every family read goes through withActor: row-level security decides what a guardian
 * sees (verified children only, delivered windows only). The queries also name the
 * delivered states themselves, so a policy change can never put a draft on a family page.
 */
const DELIVERED = "('entregado', 'abierto', 'respondido')";

export interface StudentInfo {
  id: string;
  firstName: string;
  pronoun: Pronoun;
  birthDate: string | null;
  sectionName: string;
  stage: Stage;
  tutorTitle: TutorTitle;
  tutorStaffId: string | null;
  tutorName: string | null;
  schoolYear: number;
}

export type BehindRow = {
  kind: BehindKind;
  label: string;
  text: string;
};

export interface MyReply {
  id: string;
  text: string | null;
  transcript: string | null;
  audioSeconds: number | null;
  audioUrl: string | null;
  createdAt: Date;
}

export interface WindowView {
  id: string;
  status: "entregado" | "abierto" | "respondido";
  variant: StageVariant;
  draftedBy: "pipeline" | "staff" | "student" | null;
  student: StudentInfo;
  age: number | null;
  week: WeekInfo;
  moment: string;
  contextLine: string | null;
  childWords: string | null;
  question: string;
  guidance: string | null;
  tutorLine: string | null;
  pdp: PdpQuestion | null;
  observedOn: string | null;
  author: { name: string; isSectionTutor: boolean } | null;
  photo: { src: string; srcSet: string; alt: string } | null;
  drawing: { src: string; srcSet: string; alt: string } | null;
  childAudio: { src: string; seconds: number } | null;
  behind: BehindRow[];
  ruta: { month: number; title: string } | null;
  myReplies: MyReply[];
  myRequests: ("conversacion" | "acepta_propuesta")[];
  yearCount: number;
  /** The child's newest delivered window: the only one that opens with the shutters. */
  isLatest: boolean;
  nextArrival: Date | null;
  canReplyByVoice: boolean;
}

type StudentRow = {
  id: string;
  first_name: string;
  family_pronoun: Pronoun;
  birth_date: string | null;
  section_name: string;
  stage: Stage;
  tutor_title: TutorTitle;
  tutor_staff_id: string | null;
  tutor_name: string | null;
  school_year: number;
};

const STUDENT_SELECT = `
  st.id, st.first_name, st.family_pronoun, st.birth_date::text as birth_date,
  s.name as section_name, s.stage, s.tutor_title, s.tutor_staff_id, s.school_year,
  t.display_name as tutor_name`;
const STUDENT_FROM = `
  public.students st
  join public.sections s on s.id = st.section_id
  left join public.staff t on t.id = s.tutor_staff_id`;

function toStudent(r: StudentRow): StudentInfo {
  return {
    id: r.id,
    firstName: r.first_name,
    pronoun: r.family_pronoun,
    birthDate: r.birth_date,
    sectionName: r.section_name,
    stage: r.stage,
    tutorTitle: r.tutor_title,
    tutorStaffId: r.tutor_staff_id,
    tutorName: r.tutor_name,
    schoolYear: Number(r.school_year),
  };
}

const WEEK_COLUMNS = `wk.id, wk.number, wk.school_year, wk.starts_on::text as starts_on,
  wk.ends_on::text as ends_on, wk.send_at, wk.is_holiday, wk.holiday_label`;

function toWeek(r: Record<string, unknown>): WeekInfo {
  return {
    id: String(r.id),
    number: Number(r.number),
    school_year: Number(r.school_year),
    starts_on: String(r.starts_on),
    ends_on: String(r.ends_on),
    send_at: new Date(r.send_at as string | Date),
    is_holiday: Boolean(r.is_holiday),
    holiday_label: (r.holiday_label as string | null) ?? null,
  };
}

async function schoolWeeks(tx: Tx, schoolYear: number): Promise<WeekInfo[]> {
  const rows = await tx.query(
    `select ${WEEK_COLUMNS} from public.weeks wk where wk.school_year = $1 order by wk.number`,
    [schoolYear],
  );
  return rows.map(toWeek);
}

/**
 * A delivered window of one of the guardian's children, or null (not theirs, not
 * delivered, or not there: the same answer). Records the first open on the way in.
 */
export async function loadWindow(
  actor: Actor,
  windowId: string,
  now: Date,
  options: { markOpened?: boolean } = {},
): Promise<WindowView | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, async (tx) => {
    const row = await tx.maybeOne<Record<string, unknown> & StudentRow>(
      `select w.id as window_id, w.status, w.stage_variant, w.drafted_by, w.moment, w.context_line,
              w.child_words, w.child_audio_path, w.child_audio_seconds::float8 as child_audio_seconds,
              w.photo_path, w.photo_alt, w.drawing_path, w.drawing_alt, w.question,
              w.question_guidance, w.tutor_line, w.pdp_question, w.observed_on::text as observed_on,
              w.author_staff_id, a.display_name as author_name, w.week_id,
              rp.month as ruta_month, rp.title as ruta_title,
              app.window_media_allowed(w.id, 'foto') as foto_ok,
              app.window_media_allowed(w.id, 'dibujo') as dibujo_ok,
              app.window_media_allowed(w.id, 'audio') as audio_ok, ${STUDENT_SELECT}
         from public.windows w
         join public.students st on st.id = w.student_id
         join public.sections s on s.id = st.section_id
         left join public.staff t on t.id = s.tutor_staff_id
         left join public.staff a on a.id = w.author_staff_id
         left join public.ruta_practices rp on rp.id = w.ruta_practice_id
        where w.id = $1 and w.status in ${DELIVERED}`,
      [windowId],
    );
    if (!row || !row.moment || !row.question) return null;
    if (options.markOpened) {
      await tx.query("select app.mark_window_opened($1)", [windowId]);
    }
    const student = toStudent(row);
    const weeks = await schoolWeeks(tx, student.schoolYear);
    const week = weeks.find((w) => w.id === row.week_id);
    if (!week) return null;

    const behind = await tx.query<BehindRow>(
      "select kind, label, text from public.window_behind where window_id = $1 order by position",
      [windowId],
    );
    const replies = await tx.query<{
      id: string;
      text: string | null;
      transcript: string | null;
      has_audio: boolean;
      audio_seconds: number | null;
      created_at: Date;
    }>(
      `select id, text, transcript, audio_path is not null as has_audio,
              audio_seconds::float8 as audio_seconds, created_at
         from public.replies where window_id = $1 and guardian_id = $2 order by created_at`,
      [windowId, actor.id],
    );
    const requests = await tx.query<{ kind: "conversacion" | "acepta_propuesta" }>(
      "select kind from public.conversation_requests where window_id = $1 and guardian_id = $2",
      [windowId, actor.id],
    );
    const { n } = await tx.one<{ n: number }>(
      `select count(*)::int as n from public.windows w join public.weeks wk on wk.id = w.week_id
        where w.student_id = $1 and wk.school_year = $2 and w.status in ${DELIVERED}`,
      [student.id, student.schoolYear],
    );
    const latest = await tx.maybeOne<{ id: string }>(
      `select w.id from public.windows w join public.weeks wk on wk.id = w.week_id
        where w.student_id = $1 and w.status in ${DELIVERED}
        order by wk.starts_on desc limit 1`,
      [student.id],
    );
    const voice = await tx.maybeOne(
      `select 1 from public.consents
        where guardian_id = $1 and student_id = $2 and kind = 'voz' and revoked_at is null`,
      [actor.id, student.id],
    );
    const status = (
      await tx.one<{ status: WindowView["status"] }>(
        "select status from public.windows where id = $1",
        [windowId],
      )
    ).status;

    // Signatures expire in real time, never on the demo clock.
    const signedAt = new Date();
    const media = (kind: "foto" | "dibujo", alt: unknown) => {
      const src = familyMediaUrl(windowId, kind, signedAt);
      return { src: `${src}&w=780`, srcSet: imageSrcSet(src), alt: String(alt ?? "") };
    };
    return {
      id: windowId,
      status,
      variant: row.stage_variant as StageVariant,
      draftedBy: (row.drafted_by as WindowView["draftedBy"]) ?? null,
      student,
      age: student.birthDate ? ageOn(student.birthDate, week.ends_on) : null,
      week,
      moment: String(row.moment),
      contextLine: (row.context_line as string | null) ?? null,
      childWords: (row.child_words as string | null) ?? null,
      question: String(row.question),
      guidance: (row.question_guidance as string | null) ?? null,
      tutorLine: (row.tutor_line as string | null) ?? null,
      pdp: (row.pdp_question as PdpQuestion | null) ?? null,
      observedOn: (row.observed_on as string | null) ?? null,
      author: row.author_name
        ? {
            name: String(row.author_name),
            isSectionTutor: row.author_staff_id === student.tutorStaffId,
          }
        : null,
      // app.window_media_allowed: a consent revoked after delivery hides the media at once.
      photo: row.photo_path && row.foto_ok ? media("foto", row.photo_alt) : null,
      drawing: row.drawing_path && row.dibujo_ok ? media("dibujo", row.drawing_alt) : null,
      childAudio:
        row.child_audio_path && row.child_audio_seconds && row.audio_ok
          ? {
              src: familyMediaUrl(windowId, "voz", signedAt),
              seconds: Number(row.child_audio_seconds),
            }
          : null,
      behind,
      ruta: row.ruta_month
        ? { month: Number(row.ruta_month), title: String(row.ruta_title) }
        : null,
      myReplies: replies.map((r) => ({
        id: r.id,
        text: r.text,
        transcript: r.transcript,
        audioSeconds: r.audio_seconds === null ? null : Number(r.audio_seconds),
        audioUrl: r.has_audio ? familyMediaUrl(windowId, `respuesta-${r.id}`, signedAt) : null,
        createdAt: new Date(r.created_at),
      })),
      myRequests: requests.map((r) => r.kind),
      yearCount: n,
      isLatest: latest?.id === windowId,
      nextArrival: nextArrival(weeks, now),
      canReplyByVoice: Boolean(voice),
    };
  });
}

/**
 * Whether /ventana/[id] has anything for this guardian (the window, or a plain state for
 * their own child's window). Run by the segment's layout before anything streams, so
 * another family's id and a missing id both get a real 404.
 */
export async function familyWindowExists(actor: Actor, windowId: string): Promise<boolean> {
  if (actor.kind !== "guardian") return false;
  return withActor(actor, async (tx) => {
    const r = await tx.one<{ ok: boolean }>(
      `select exists (select 1 from public.windows w
                       where w.id = $1 and w.status in ${DELIVERED}
                         and w.moment is not null and w.question is not null)
           or exists (select 1 from app.family_window_note($1)) as ok`,
      [windowId],
    );
    return r.ok;
  });
}

/** Whether /hilo/[studentId] is one of this guardian's own verified children. */
export async function familyStudentExists(actor: Actor, studentId: string): Promise<boolean> {
  if (actor.kind !== "guardian") return false;
  return withActor(actor, async (tx) => {
    const r = await tx.one<{ ok: boolean }>(
      "select $1::uuid in (select app.my_student_ids()) as ok",
      [studentId],
    );
    return r.ok;
  });
}

/** A not-delivered window of the guardian's own child: withdrawn, or still on its way. */
export async function loadWindowNote(
  actor: Actor,
  windowId: string,
  now: Date,
): Promise<{
  state: "retirada" | "pendiente";
  student: StudentInfo;
  week: WeekInfo;
  nextArrival: Date | null;
} | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, async (tx) => {
    const note = await tx.maybeOne<{
      state: "retirada" | "pendiente";
      student_id: string;
      week_id: string;
    }>("select state, student_id, week_id from app.family_window_note($1)", [windowId]);
    if (!note) return null;
    const s = await tx.maybeOne<StudentRow>(
      `select ${STUDENT_SELECT} from ${STUDENT_FROM} where st.id = $1`,
      [note.student_id],
    );
    if (!s) return null;
    const student = toStudent(s);
    const weeks = await schoolWeeks(tx, student.schoolYear);
    const week = weeks.find((w) => w.id === note.week_id);
    if (!week) return null;
    return { state: note.state, student, week, nextArrival: nextArrival(weeks, now) };
  });
}

/** Media of a delivered window as the guardian may read it (route handler). */
export async function loadWindowMediaPath(
  actor: Actor,
  windowId: string,
  kind: string,
): Promise<string | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, async (tx) => {
    if (kind.startsWith("respuesta-")) {
      const r = await tx.maybeOne<{ audio_path: string | null }>(
        `select r.audio_path from public.replies r
          where r.id = $1 and r.window_id = $2 and r.guardian_id = $3`,
        [kind.slice("respuesta-".length), windowId, actor.id],
      );
      return r?.audio_path ?? null;
    }
    const media = {
      foto: ["photo_path", "foto"],
      dibujo: ["drawing_path", "dibujo"],
      voz: ["child_audio_path", "audio"],
    }[kind as "foto" | "dibujo" | "voz"];
    if (!media) return null;
    // Consent is checked on every request (app.window_media_allowed), not only when the page
    // signed the URL: a revocation stops a URL already handed out.
    const w = await tx.maybeOne<{ path: string | null }>(
      `select ${media[0]} as path from public.windows
        where id = $1 and status in ${DELIVERED} and app.window_media_allowed(id, $2)`,
      [windowId, media[1]],
    );
    return w?.path ?? null;
  });
}

// ── Inicio (E6-11) ─────────────────────────────────────────────────────────────────────

export interface WindowSummary {
  id: string;
  week: WeekInfo;
  variant: StageVariant;
  moment: string;
  question: string;
  opened: boolean;
  /** "student" when the student wrote the moment (Global Secondary): their own words. */
  draftedBy: WindowView["draftedBy"];
}

export type ThisWeek =
  /** This week's window is here. */
  | { kind: "entregada" }
  /** This week's window has not been sent yet: it arrives at `at`. */
  | { kind: "en_camino"; at: Date }
  /** Holiday week: no cycle. */
  | { kind: "feriado"; label: string | null }
  /** Sent time passed and there is no window: why, said plainly. */
  | { kind: "sin_ventana"; reason: "retirada" | "ausente" | "sin_clases" | "ninguna" }
  /** Outside the school calendar. */
  | { kind: "fuera_de_calendario" };

export interface HomeChild {
  student: StudentInfo;
  /** This week's window if delivered, else the latest delivered one (or none yet). */
  window: WindowSummary | null;
  thisWeek: ThisWeek;
  yearCount: number;
}

export interface HomeView {
  guardianName: string | null;
  children: HomeChild[];
  pendingLinks: number;
  nextArrival: Date | null;
  week: WeekInfo | null;
}

export async function loadHome(actor: Actor, now: Date): Promise<HomeView | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, async (tx) => {
    const me = await tx.maybeOne<{ preferred_name: string | null }>(
      "select preferred_name from public.guardians where id = $1",
      [actor.id],
    );
    const { pending } = await tx.one<{ pending: number }>(
      `select count(*)::int as pending from public.guardian_students
        where guardian_id = $1 and verified_at is null and revoked_at is null`,
      [actor.id],
    );
    const students = (
      await tx.query<StudentRow>(
        `select ${STUDENT_SELECT} from ${STUDENT_FROM}
          where st.id in (select app.my_student_ids()) and st.active
          order by st.birth_date nulls last, st.first_name`,
      )
    ).map(toStudent);

    const weeksByYear = new Map<number, WeekInfo[]>();
    const weeksOf = async (year: number) => {
      if (!weeksByYear.has(year)) weeksByYear.set(year, await schoolWeeks(tx, year));
      return weeksByYear.get(year)!;
    };

    const children: HomeChild[] = [];
    let homeWeek: WeekInfo | null = null;
    let arrival: Date | null = null;
    for (const student of students) {
      const weeks = await weeksOf(student.schoolYear);
      const current = weekAt(weeks, now);
      homeWeek ??= current;
      arrival ??= nextArrival(weeks, now);
      const rows = await tx.query<Record<string, unknown>>(
        `select w.id as window_id, w.stage_variant, w.drafted_by, w.moment, w.question, w.opened_at,
                ${WEEK_COLUMNS}
           from public.windows w join public.weeks wk on wk.id = w.week_id
          where w.student_id = $1 and wk.school_year = $2 and w.status in ${DELIVERED}
            and w.moment is not null and w.question is not null
          order by wk.number desc`,
        [student.id, student.schoolYear],
      );
      const latest = rows[0];
      const window: WindowSummary | null = latest
        ? {
            id: String(latest.window_id),
            week: toWeek(latest),
            variant: latest.stage_variant as StageVariant,
            moment: String(latest.moment),
            question: String(latest.question),
            opened: latest.opened_at !== null,
            draftedBy: (latest.drafted_by as WindowView["draftedBy"]) ?? null,
          }
        : null;

      let thisWeek: ThisWeek;
      if (!current) thisWeek = { kind: "fuera_de_calendario" };
      else if (window && window.week.id === current.id) thisWeek = { kind: "entregada" };
      else if (current.is_holiday) thisWeek = { kind: "feriado", label: current.holiday_label };
      else if (now.getTime() < current.send_at.getTime())
        thisWeek = { kind: "en_camino", at: current.send_at };
      else {
        const { note } = await tx.one<{ note: string | null }>(
          "select app.family_week_note($1, $2) as note",
          [student.id, current.id],
        );
        thisWeek = {
          kind: "sin_ventana",
          reason: (note ?? "ninguna") as "retirada" | "ausente" | "sin_clases" | "ninguna",
        };
      }
      children.push({ student, window, thisWeek, yearCount: rows.length });
    }
    return {
      guardianName: me?.preferred_name ?? null,
      children,
      pendingLinks: pending,
      nextArrival: arrival,
      week: homeWeek,
    };
  });
}

// ── The year thread (E8-01, E8-02) ─────────────────────────────────────────────────────

export interface ThreadItem {
  id: string;
  week: WeekInfo;
  pdp: PdpQuestion | null;
  moment: string;
  variant: StageVariant;
}

export interface ThreadView {
  student: StudentInfo;
  items: ThreadItem[];
  /** The newest delivered window regardless of the filter (the back link). */
  latest: ThreadItem | null;
  total: number;
  pattern: { statement: string; detail: string | null } | null;
  nextArrival: Date | null;
}

export function parsePdpFilter(value: string | string[] | undefined): PdpQuestion | null {
  const v = Array.isArray(value) ? value[0] : value;
  return (PDP_QUESTIONS as readonly string[]).includes(v ?? "") ? (v as PdpQuestion) : null;
}

export async function loadThread(
  actor: Actor,
  studentId: string,
  filter: PdpQuestion | null,
  now: Date,
): Promise<ThreadView | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, async (tx) => {
    const s = await tx.maybeOne<StudentRow>(
      `select ${STUDENT_SELECT} from ${STUDENT_FROM}
        where st.id = $1 and st.id in (select app.my_student_ids())`,
      [studentId],
    );
    if (!s) return null;
    const student = toStudent(s);
    const rows = await tx.query<Record<string, unknown>>(
      `select w.id as window_id, w.pdp_question, w.moment, w.stage_variant, ${WEEK_COLUMNS}
         from public.windows w join public.weeks wk on wk.id = w.week_id
        where w.student_id = $1 and wk.school_year = $2 and w.status in ${DELIVERED}
          and w.moment is not null
        order by wk.number desc`,
      [student.id, student.schoolYear],
    );
    const all: ThreadItem[] = rows.map((r) => ({
      id: String(r.window_id),
      week: toWeek(r),
      pdp: (r.pdp_question as PdpQuestion | null) ?? null,
      moment: String(r.moment),
      variant: r.stage_variant as StageVariant,
    }));
    const pattern = await tx.maybeOne<{ statement: string; detail: string | null }>(
      `select statement, detail from public.thread_patterns
        where student_id = $1 and school_year = $2 and status = 'aprobado'
        order by reviewed_at desc limit 1`,
      [student.id, student.schoolYear],
    );
    const weeks = await schoolWeeks(tx, student.schoolYear);
    return {
      student,
      items: filter ? all.filter((i) => i.pdp === filter) : all,
      latest: all[0] ?? null,
      total: all.length,
      pattern,
      nextArrival: nextArrival(weeks, now),
    };
  });
}

/** What the reply screen needs: the question and who reads the reply. */
export async function loadReplyContext(actor: Actor, windowId: string, now: Date) {
  const view = await loadWindow(actor, windowId, now);
  if (!view) return null;
  return {
    windowId: view.id,
    question: view.question,
    variant: view.variant,
    weekNumber: view.week.number,
    student: view.student,
    canReplyByVoice: view.canReplyByVoice,
    repliedBefore: view.myReplies.length > 0,
  };
}
