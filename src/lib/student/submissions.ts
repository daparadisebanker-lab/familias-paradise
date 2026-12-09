import { z } from "zod";

import { withActor, type Tx } from "@/lib/db";
import { LIMITS, text } from "@/lib/domain/schemas";

import { StudentError } from "./errors";
import { weekAt, weekdays, writingOpen, type WeekInfo } from "./week";

/**
 * E9-01: a Global Secondary student writes this week's moment, saves drafts, sends it to the
 * tutor, declines to share, or withdraws it. Every call runs as the student (withActor), so
 * row-level security and the submission trigger (migration 0700) decide. Nothing here can
 * approve or deliver: the window it produces is a 'borrador' for the tutor.
 */
export type StudentRef = { kind: "student"; id: string; sessionId?: string };

/** Where the student's window is, as the student reads it. */
export type Progress =
  | "sin_empezar"
  | "borrador"
  | "con_tutor"
  | "aprobada"
  | "entregada"
  | "no_compartida"
  | "retirada"
  | "no_enviada";

export const draftInput = z.object({
  moment: z.union([text(LIMITS.moment, 1), z.literal("").transform(() => null)]).nullable(),
  question: z.union([text(LIMITS.question, 1), z.literal("").transform(() => null)]).nullable(),
  observedOn: z.union([z.iso.date(), z.literal("").transform(() => null)]).nullable(),
});
export type DraftInput = z.input<typeof draftInput>;

export const sendInput = draftInput.extend({
  moment: text(LIMITS.moment, 3),
});

export const declineInput = z.object({ tutorMaySendLine: z.boolean() });

export interface Submission {
  id: string;
  week_id: string;
  moment: string | null;
  question: string | null;
  observed_on: string | null;
  status: "borrador" | "enviado" | "usado" | "retirado";
  declined_at: Date | null;
  tutor_may_send_line: boolean;
  window_id: string | null;
  sent_at: Date | null;
  updated_at: Date;
}

export interface StudentHome {
  student: { firstName: string; sectionName: string; stage: string; birthDate: string | null };
  tutor: { displayName: string; roleLine: string } | null;
  week: WeekInfo | null;
  days: string[];
  open: boolean;
  submission: Submission | null;
  progress: Progress;
  talkRequested: boolean;
}

const SUBMISSION_COLUMNS = `id, week_id, moment, question, observed_on::text as observed_on, status,
  declined_at, tutor_may_send_line, window_id, sent_at, updated_at`;

async function profile(tx: Tx, studentId: string) {
  return tx.one<{
    first_name: string;
    section_name: string;
    stage: string;
    birth_date: string | null;
    tutor_name: string | null;
  }>(
    `select st.first_name, s.name as section_name, s.stage::text as stage,
            st.birth_date::text as birth_date, t.display_name as tutor_name
       from public.students st
       join public.sections s on s.id = st.section_id
       left join public.staff t on t.id = s.tutor_staff_id
      where st.id = $1`,
    [studentId],
  );
}

async function submissionFor(tx: Tx, studentId: string, weekId: string) {
  return tx.maybeOne<Submission & Record<string, unknown>>(
    `select ${SUBMISSION_COLUMNS} from public.student_submissions where student_id = $1 and week_id = $2`,
    [studentId, weekId],
  );
}

/** Spanish role line for a tutor display name ("Prof. Diego R." → "su tutor"). */
function roleLine(stage: string): string {
  return stage === "early_years" ? "su maestra" : "su tutor";
}

export async function loadStudentHome(actor: StudentRef, now: Date): Promise<StudentHome> {
  return withActor(actor, async (tx) => {
    const p = await profile(tx, actor.id);
    const week = await weekAt(tx, now);
    const submission = week ? await submissionFor(tx, actor.id, week.id) : null;
    let progress: Progress = "sin_empezar";
    if (submission) {
      const row = await tx.maybeOne<{ progress: Progress }>(
        "select progress from app.student_week_progress() where submission_id = $1",
        [submission.id],
      );
      progress = row?.progress ?? "borrador";
    }
    const talk = await tx.maybeOne(
      "select 1 from public.student_talk_requests where student_id = $1 and seen_at is null",
      [actor.id],
    );
    return {
      student: {
        firstName: p.first_name,
        sectionName: p.section_name,
        stage: p.stage,
        birthDate: p.birth_date,
      },
      tutor: p.tutor_name ? { displayName: p.tutor_name, roleLine: roleLine(p.stage) } : null,
      week,
      days: week ? weekdays(week) : [],
      open: writingOpen(week, now),
      submission,
      progress,
      talkRequested: Boolean(talk),
    };
  });
}

async function openWeek(tx: Tx, now: Date): Promise<WeekInfo> {
  const week = await weekAt(tx, now);
  if (!week || !writingOpen(week, now)) throw new StudentError("writing_closed");
  return week;
}

/**
 * Autosave. Only while the submission is a draft: once sent, changes go through send()
 * so the tutor's copy is updated in one step.
 */
export async function saveDraft(
  actor: StudentRef,
  now: Date,
  raw: DraftInput,
): Promise<{ savedAt: Date }> {
  const input = draftInput.parse(raw);
  return withActor(actor, async (tx) => {
    const week = await openWeek(tx, now);
    const existing = await submissionFor(tx, actor.id, week.id);
    if (existing && existing.status !== "borrador")
      throw new StudentError("submission_already_sent");
    if (!input.moment && !existing) return { savedAt: now };
    if (existing) {
      await tx.query(
        `update public.student_submissions set moment = $2, question = $3, observed_on = $4
          where id = $1`,
        [existing.id, input.moment, input.question, input.observedOn],
      );
    } else {
      await tx.query(
        `insert into public.student_submissions (student_id, week_id, moment, question, observed_on, status)
         values ($1, $2, $3, $4, $5, 'borrador')`,
        [actor.id, week.id, input.moment, input.question, input.observedOn],
      );
    }
    return { savedAt: now };
  });
}

/**
 * Send to the tutor (or send changes while the tutor still has it). Returns the window the
 * trigger built or updated (null when it is a hard week the tutor writes), so the caller
 * can ask Drafting to check it.
 */
export async function sendToTutor(
  actor: StudentRef,
  now: Date,
  raw: z.input<typeof sendInput>,
): Promise<{ windowId: string | null }> {
  const input = sendInput.parse(raw);
  return withActor(actor, async (tx) => {
    const week = await openWeek(tx, now);
    const existing = await submissionFor(tx, actor.id, week.id);
    if (existing?.status === "retirado") throw new StudentError("submission_window_closed");
    if (existing) {
      await tx.query(
        `update public.student_submissions
            set moment = $2, question = $3, observed_on = $4, status = 'enviado',
                share_with_family = true, declined_at = null, tutor_may_send_line = false
          where id = $1`,
        [existing.id, input.moment, input.question, input.observedOn],
      );
    } else {
      await tx.query(
        `insert into public.student_submissions
           (student_id, week_id, moment, question, observed_on, status, share_with_family)
         values ($1, $2, $3, $4, $5, 'enviado', true)`,
        [actor.id, week.id, input.moment, input.question, input.observedOn],
      );
    }
    const row = await tx.one<{ window_id: string | null }>(
      "select window_id from public.student_submissions where student_id = $1 and week_id = $2",
      [actor.id, week.id],
    );
    return { windowId: row.window_id };
  });
}

/**
 * "Esta semana prefiero no compartir." No window from the student this week, and the draft
 * text is cleared: what is not shared is not kept.
 */
export async function declineThisWeek(
  actor: StudentRef,
  now: Date,
  raw: z.input<typeof declineInput>,
): Promise<void> {
  const input = declineInput.parse(raw);
  await withActor(actor, async (tx) => {
    const week = await openWeek(tx, now);
    const existing = await submissionFor(tx, actor.id, week.id);
    if (existing?.status === "retirado") throw new StudentError("submission_window_closed");
    if (existing) {
      await tx.query(
        `update public.student_submissions
            set declined_at = $2, status = 'enviado', share_with_family = false,
                tutor_may_send_line = $3, moment = null, question = null, observed_on = null
          where id = $1`,
        [existing.id, now, input.tutorMaySendLine],
      );
    } else {
      await tx.query(
        `insert into public.student_submissions
           (student_id, week_id, moment, status, share_with_family, declined_at, tutor_may_send_line)
         values ($1, $2, null, 'enviado', false, $3, $4)`,
        [actor.id, week.id, now, input.tutorMaySendLine],
      );
    }
  });
}

/** Back to writing after a decline (before Friday's close). */
export async function undoDecline(actor: StudentRef, now: Date): Promise<void> {
  await withActor(actor, async (tx) => {
    const week = await openWeek(tx, now);
    const existing = await submissionFor(tx, actor.id, week.id);
    if (!existing?.declined_at) return;
    await tx.query(
      `update public.student_submissions
          set declined_at = null, tutor_may_send_line = false, status = 'borrador'
        where id = $1`,
      [existing.id],
    );
  });
}

/** Withdraw what was sent. The window built from it is discarded unless already delivered. */
export async function withdraw(actor: StudentRef, now: Date): Promise<void> {
  await withActor(actor, async (tx) => {
    const week = await openWeek(tx, now);
    const existing = await submissionFor(tx, actor.id, week.id);
    if (!existing || existing.status !== "enviado") return;
    await tx.query("update public.student_submissions set status = 'retirado' where id = $1", [
      existing.id,
    ]);
  });
}

/** "Hablar con mi tutor": a request to talk, without any text. */
export async function requestTalk(actor: StudentRef): Promise<void> {
  await withActor(actor, async (tx) => {
    const open = await tx.maybeOne(
      "select 1 from public.student_talk_requests where student_id = $1 and seen_at is null",
      [actor.id],
    );
    if (open) return;
    await tx.query("insert into public.student_talk_requests (student_id) values ($1)", [actor.id]);
  });
}

export interface PastWindow {
  id: string;
  number: number;
  ends_on: string;
  moment: string | null;
  tutor_line: string | null;
  question: string | null;
  drafted_by: string | null;
  author: string | null;
}

/** The student's own delivered windows, newest first (RLS: own and delivered only). */
export async function pastWindows(actor: StudentRef): Promise<PastWindow[]> {
  return withActor(actor, (tx) =>
    tx.query<PastWindow & Record<string, unknown>>(
      `select w.id, wk.number, wk.ends_on::text as ends_on, w.moment, w.tutor_line, w.question,
              w.drafted_by::text as drafted_by, s.display_name as author
         from public.windows w
         join public.weeks wk on wk.id = w.week_id
         left join public.staff s on s.id = w.author_staff_id
        where w.student_id = $1 and w.status in ('entregado', 'abierto', 'respondido')
        order by wk.number desc`,
      [actor.id],
    ),
  );
}
