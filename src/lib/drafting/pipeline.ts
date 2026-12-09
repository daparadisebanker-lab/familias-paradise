import { asSystem, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { env } from "@/lib/env";
import { limaParts } from "@/lib/format";
import { runJob, type JobOutcome } from "@/lib/jobs/run";
import { errorCode, log } from "@/lib/log";
import { getClock, getDrafter, getMessenger, getTranscriber } from "@/lib/ports";
import type { DraftUsage } from "@/lib/ports/drafter";

import { sortFlags, type CheckFlag } from "./checks";
import {
  ScreenUnavailableError,
  decide,
  type BehindRow,
  type Decision,
  type DraftContext,
} from "./core";
import { loadRecords } from "./records";
import { recheckWindow } from "./recheck";
import { clip } from "./text";

/**
 * The drafting pipeline (E3), with the database. Two entry points other areas and the
 * scheduler use:
 *
 *   processCapture(captureId)        capture → transcribe → screen → draft → checks →
 *                                    window `listo` / `marcado` / `dificil`
 *   processStudentWindow(windowId)   Global Secondary: checks on the student's own text
 *                                    (never rewritten) → `listo` / `marcado` / `dificil`
 *   processPending()                 the job `redactar-capturas`: everything waiting
 *
 * Safety under retries and concurrent runs:
 *   - each capture is claimed through runJob("redactar-captura", captureId): a second run
 *     while the first is running, or after it succeeded, is skipped; a failed run can be
 *     retried. A claim older than 10 minutes that never finished is released by the sweep;
 *   - every write is a compare-and-set on the window's status (and, for student text, on
 *     the text itself): if the window moved meanwhile, the transaction rolls back;
 *   - no transaction is held during a model or speech call.
 * Every run (success, hard week, or error) is recorded in draft_runs (E3-08).
 */
export const DRAFTING_JOB = "redactar-capturas";
export const CAPTURE_JOB = "redactar-captura";
export const STUDENT_JOB = "revisar-ventana-estudiante";
export const REVIEW_JOB = "revisar-edicion";

/** After this many failed runs for one capture the sweep stops retrying it. */
export const MAX_ERROR_RUNS = 3;
const STALE_CLAIM_MINUTES = 10;

/** What started a run. "review": a tutor edited the text and the review asked for a re-check. */
export type Trigger = "job" | "capture" | "student" | "manual" | "review";

type CaptureRow = {
  capture_id: string;
  student_id: string;
  staff_id: string;
  week_id: string;
  audio_path: string | null;
  transcript: string | null;
  observed_on: string;
  photo_path: string | null;
  child_audio_path: string | null;
  child_audio_seconds: string | null;
  drawing_path: string | null;
  window_id: string | null;
  status: string | null;
  stage_variant: string | null;
  first_name: string;
  section_id: string;
  stage: Stage;
  grade_label: string;
  tutor_staff_id: string | null;
  school_year: number;
  week_number: number;
};

const CAPTURE_SQL = `
  select c.id as capture_id, c.student_id, c.staff_id, c.week_id, c.audio_path, c.transcript,
         to_char(c.observed_on, 'YYYY-MM-DD') as observed_on,
         c.photo_path, c.child_audio_path, c.child_audio_seconds::text as child_audio_seconds,
         c.drawing_path,
         w.id as window_id, w.status::text as status, w.stage_variant::text as stage_variant,
         s.first_name, s.section_id, sec.stage::text as stage, sec.grade_label, sec.tutor_staff_id,
         wk.school_year, wk.number as week_number
    from public.captures c
    join public.students s on s.id = c.student_id
    join public.sections sec on sec.id = s.section_id
    join public.weeks wk on wk.id = c.week_id
    left join lateral (
      select w.* from public.windows w
       where w.capture_id = c.id or (w.student_id = c.student_id and w.week_id = c.week_id)
       order by (w.capture_id = c.id) desc nulls last
       limit 1
    ) w on true
   where c.id = $1`;

function mimeOf(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase();
  return ext === "webm"
    ? "audio/webm"
    : ext === "mp4" || ext === "m4a"
      ? "audio/mp4"
      : ext === "ogg"
        ? "audio/ogg"
        : "audio/wav";
}

interface RunRecord {
  windowId: string;
  captureId: string | null;
  decision: Decision | null;
  transcribeMs: number | null;
  error: string | null;
  trigger: Trigger;
  sensitiveBy?: "screen_unavailable";
}

async function recordRun(tx: Tx, r: RunRecord): Promise<void> {
  const d = r.decision;
  const drafter = getDrafter().name;
  await tx.query(
    `insert into public.draft_runs
       (window_id, capture_id, prompt_version, model, input_tokens, output_tokens, cost_usd_micros,
        latency_ms, transcribe_ms, outcome, error, checks, reason, suggestion, sensitive_categories,
        sensitive_by, drafter, transcriber, cache_read_tokens, cache_write_tokens, dropped_rows,
        injection_found, drafter_called, trigger)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15::text[], $16, $17, $18,
             $19, $20, $21, $22, $23, $24)`,
    [
      r.windowId,
      r.captureId,
      clip(d?.run.promptVersion ?? "gate-1", 40),
      clip(d?.run.model ?? "none", 80),
      d?.run.usage.inputTokens ?? 0,
      d?.run.usage.outputTokens ?? 0,
      d?.run.usage.costUsdMicros ?? 0,
      d?.run.latencyMs ?? 0,
      r.transcribeMs,
      r.error ? (r.sensitiveBy ? "dificil" : "error") : d!.outcome,
      r.error ? clip(r.error, 500) : null,
      JSON.stringify(d?.checks ?? {}),
      d?.reason ??
        (r.sensitiveBy ? "No se pudo revisar si es un tema sensible: la escribe usted." : null),
      d?.suggestion ?? null,
      d?.sensitive?.categories ?? [],
      r.sensitiveBy ?? d?.sensitive?.by ?? null,
      clip(drafter, 40),
      clip(getTranscriber().name, 40),
      d?.run.usage.cacheReadTokens ?? 0,
      d?.run.usage.cacheWriteTokens ?? 0,
      Math.min(10, d?.droppedRows ?? 0),
      d?.injectionFound ?? false,
      d?.drafterCalled ?? false,
      r.trigger,
    ],
  );
}

/** Tell the tutor a window needs their own words (no content in the message). */
async function notifyTutor(tx: Tx, windowId: string, tutorId: string | null): Promise<void> {
  if (!tutorId) return;
  const tutor = await tx.maybeOne<{ email: string }>(
    "select email from public.staff_private where staff_id = $1",
    [tutorId],
  );
  if (!tutor) return;
  await getMessenger().send(
    {
      channel: "email",
      to: tutor.email,
      template: "aviso_semana_dificil",
      variables: { url: `${env().APP_URL}/docente/revision` },
      idempotencyKey: `dificil:${windowId}`,
    },
    tx,
  );
}

/** Route a window to the hard-week path: no draft, the tutor writes it (constraint-safe). */
async function routeToDificil(
  tx: Tx,
  args: { windowId: string; from: string[]; tutorId: string | null },
): Promise<boolean> {
  const moved = await tx.maybeOne<{ id: string }>(
    `update public.windows
        set stage_variant = 'dificil', status = 'dificil', drafted_by = null,
            moment = null, question = null, question_guidance = null, child_words = null,
            tutor_line = null, photo_path = null, photo_alt = null, ruta_practice_id = null
      where id = $1 and status::text = any($2::text[]) and stage_variant <> 'dificil'
      returning id`,
    [args.windowId, args.from],
  );
  if (!moved) return false;
  await tx.query("delete from public.window_behind where window_id = $1", [args.windowId]);
  await notifyTutor(tx, args.windowId, args.tutorId);
  return true;
}

async function writeContent(
  tx: Tx,
  args: {
    windowId: string;
    decision: Decision;
    sectionId: string;
    studentId: string;
    expect: { status: string; moment?: string | null; question?: string | null };
    draftedBy: "pipeline" | "student";
    authorStaffId: string | null;
    observedOn: string | null;
    /**
     * The capture's media, copied to the window (photo; Early Years: the child's voice and
     * drawing). Each one only while its consent is in force now; the window trigger checks
     * again. Omitted for student-written text (no capture media).
     */
    media?: {
      photoPath: string | null;
      childAudioPath: string | null;
      childAudioSeconds: string | null;
      drawingPath: string | null;
      firstName: string;
    };
  },
): Promise<boolean> {
  const d = args.decision;
  const c = d.content;
  // Re-verify every source against the database inside the write (never trust the model,
  // and the records could have changed since the context was loaded).
  let rows: BehindRow[] = c?.behind ?? [];
  const unitIds = rows
    .filter((r) => r.source_ref?.startsWith("syllabus:"))
    .map((r) => r.source_ref!.slice(9));
  const goalIds = rows
    .filter((r) => r.source_ref?.startsWith("mapa:"))
    .map((r) => r.source_ref!.slice(5));
  const okUnits = new Set(
    (
      await tx.query<{ id: string }>(
        "select id::text as id from public.syllabus_units where section_id = $1 and id::text = any($2::text[])",
        [args.sectionId, unitIds],
      )
    ).map((r) => r.id),
  );
  const okGoals = new Set(
    (
      await tx.query<{ id: string }>(
        "select id::text as id from public.mapa_goals where student_id = $1 and shared_with_family and id::text = any($2::text[])",
        [args.studentId, goalIds],
      )
    ).map((r) => r.id),
  );
  rows = rows.filter((r) => {
    const ref = r.source_ref ?? "";
    if (ref.startsWith("syllabus:")) return okUnits.has(ref.slice(9));
    if (ref.startsWith("mapa:")) return okGoals.has(ref.slice(5));
    return true;
  });

  // Compare-and-set: the window must still be where we found it.
  const guard =
    args.expect.status === "transcrito"
      ? await tx.maybeOne<{ id: string }>(
          `update public.windows set status = 'borrador', drafted_by = $2
            where id = $1 and status = 'transcrito' and stage_variant <> 'dificil' returning id`,
          [args.windowId, args.draftedBy],
        )
      : await tx.maybeOne<{ id: string }>(
          `select id from public.windows
            where id = $1 and status::text = $2 and stage_variant <> 'dificil'
              and coalesce(moment, '') = coalesce($3, '') and coalesce(question, '') = coalesce($4, '')
            for update`,
          [
            args.windowId,
            args.expect.status,
            args.expect.moment ?? null,
            args.expect.question ?? null,
          ],
        );
  if (!guard) return false;

  await tx.query(
    `update public.windows
        set moment = $2, question = $3, question_guidance = $4, child_words = $5,
            tutor_line = coalesce($6, tutor_line), pdp_question = coalesce($7::public.pdp_question, pdp_question),
            ruta_practice_id = $8, author_staff_id = coalesce($9, author_staff_id),
            observed_on = coalesce($10::date, observed_on)
      where id = $1`,
    [
      args.windowId,
      c?.moment ?? null,
      c?.question ?? null,
      c?.question_guidance ?? null,
      c?.child_words ?? null,
      c?.tutor_line ?? null,
      c?.pdp_question ?? null,
      c?.ruta_practice_id ?? null,
      args.authorStaffId,
      args.observedOn,
    ],
  );
  if (args.media) {
    const m = args.media;
    const moment = c?.moment ?? null;
    await tx.query(
      `update public.windows w
          set photo_path = case when app.student_has_consent(w.student_id, 'imagen') then $2 end,
              photo_alt = case when app.student_has_consent(w.student_id, 'imagen') and $2::text is not null
                               then $3 end,
              child_audio_path = case when app.student_has_consent(w.student_id, 'voz') then $4 end,
              child_audio_seconds = case when app.student_has_consent(w.student_id, 'voz') and $4::text is not null
                                         then $5::numeric end,
              drawing_path = $6, drawing_alt = case when $6::text is not null then $7 end
        where w.id = $1`,
      [
        args.windowId,
        m.photoPath,
        // Alt text written from the moment (DESIGN_GUIDE §7).
        clip(moment ? `Foto del momento: ${moment}` : `Foto de ${m.firstName} en clase.`, 200),
        m.childAudioPath,
        m.childAudioSeconds,
        m.drawingPath,
        clip(`Dibujo de ${m.firstName}.`, 200),
      ],
    );
  }
  await tx.query("delete from public.window_behind where window_id = $1", [args.windowId]);
  for (const [i, r] of rows.entries()) {
    await tx.query(
      "insert into public.window_behind (window_id, position, kind, label, text, source_ref) values ($1, $2, $3, $4, $5, $6)",
      [args.windowId, i + 1, r.kind, r.label, r.text, r.source_ref],
    );
  }
  // Earlier open flags were about earlier text: this run's checks replace them.
  await tx.query(
    "update public.window_flags set resolved_at = now() where window_id = $1 and resolved_at is null",
    [args.windowId],
  );
  for (const f of d.flags) {
    await tx.query(
      'insert into public.window_flags (window_id, "check", message, suggestion) values ($1, $2, $3, $4)',
      [args.windowId, f.check, f.message, f.suggestion],
    );
  }
  await tx.query("update public.windows set status = $2 where id = $1", [args.windowId, d.outcome]);
  return true;
}

export interface ProcessResult {
  windowId: string | null;
  outcome: "listo" | "marcado" | "dificil" | "skipped" | "conflict";
  reason?: string;
}

/** Transcribe if needed; returns the transcript and the time it took. */
async function ensureTranscript(row: CaptureRow): Promise<{ text: string; ms: number | null }> {
  if (row.transcript && row.transcript.trim()) return { text: row.transcript, ms: null };
  if (!row.audio_path) throw new Error("capture_without_audio: nothing to transcribe");
  const t = await getTranscriber().transcribe({
    audioPath: row.audio_path,
    mimeType: mimeOf(row.audio_path),
    language: "es-PE",
  });
  const text = clip(t.text.trim(), 2000);
  await asSystem("drafting.transcribe", async (tx) => {
    await tx.query(
      "update public.captures set transcript = $2, transcribed_at = $3 where id = $1 and transcript is null",
      [row.capture_id, text, getClock().now()],
    );
    await tx.query(
      "update public.windows set status = 'transcrito' where id = $1 and status = 'capturado'",
      [row.window_id],
    );
  });
  return { text, ms: t.ms };
}

async function draftCapture(captureId: string, trigger: Trigger): Promise<ProcessResult> {
  const row = await asSystem("drafting.load", (tx) =>
    tx.maybeOne<CaptureRow>(CAPTURE_SQL, [captureId]),
  );
  if (!row) throw new Error("capture_not_found");
  if (!row.window_id || !row.status)
    return { windowId: null, outcome: "skipped", reason: "no_window" };
  if (row.stage_variant === "dificil" || !["capturado", "transcrito"].includes(row.status)) {
    return { windowId: row.window_id, outcome: "skipped", reason: `status_${row.status}` };
  }
  const windowId = row.window_id;

  let transcribeMs: number | null = null;
  try {
    const t = await ensureTranscript(row);
    transcribeMs = t.ms;
    const records = await asSystem("drafting.load", (tx) =>
      loadRecords(tx, {
        sectionId: row.section_id,
        studentId: row.student_id,
        observedOn: row.observed_on,
        schoolYear: row.school_year,
        weekNumber: row.week_number,
      }),
    );
    const studentText =
      row.stage === "global_secondary"
        ? await asSystem("drafting.load", (tx) =>
            tx.maybeOne<{ moment: string; question: string | null }>(
              `select moment, question from public.student_submissions
                where student_id = $1 and week_id = $2 and share_with_family and status in ('enviado', 'usado')`,
              [row.student_id, row.week_id],
            ),
          )
        : null;
    const ctx: DraftContext = {
      captureId: row.capture_id,
      windowId,
      studentId: row.student_id,
      firstName: row.first_name,
      stage: row.stage,
      gradeLabel: row.grade_label,
      sectionId: row.section_id,
      observedOn: row.observed_on,
      studentText,
      ...records,
    };
    const decision = await decide({ ctx, transcript: t.text, drafter: getDrafter() });

    return await asSystem("drafting.write", async (tx) => {
      if (decision.outcome === "dificil") {
        await recordRun(tx, { windowId, captureId, decision, transcribeMs, error: null, trigger });
        const moved = await routeToDificil(tx, {
          windowId,
          from: ["capturado", "transcrito"],
          tutorId: row.tutor_staff_id,
        });
        if (!moved) throw new Error("drafting_conflict: window changed during drafting");
        return { windowId, outcome: "dificil" as const, reason: decision.reason ?? undefined };
      }
      const ok = await writeContent(tx, {
        windowId,
        decision,
        sectionId: row.section_id,
        studentId: row.student_id,
        expect: { status: "transcrito" },
        draftedBy: row.stage === "global_secondary" ? "student" : "pipeline",
        authorStaffId: row.staff_id,
        observedOn: row.observed_on,
        media: {
          photoPath: row.photo_path,
          childAudioPath: row.stage === "early_years" ? row.child_audio_path : null,
          childAudioSeconds: row.stage === "early_years" ? row.child_audio_seconds : null,
          drawingPath: row.stage === "early_years" ? row.drawing_path : null,
          firstName: row.first_name,
        },
      });
      if (!ok) throw new Error("drafting_conflict: window changed during drafting");
      await recordRun(tx, { windowId, captureId, decision, transcribeMs, error: null, trigger });
      return { windowId, outcome: decision.outcome, reason: decision.reason ?? undefined };
    });
  } catch (error) {
    const code = errorCode(error);
    if (code === "drafting_conflict") return { windowId, outcome: "conflict" };
    const failures = await asSystem("drafting.fail", async (tx) => {
      const prior = await tx.one<{ n: number }>(
        "select count(*)::int as n from public.draft_runs where capture_id = $1 and outcome = 'error'",
        [captureId],
      );
      const screenDown = error instanceof ScreenUnavailableError;
      // Fails closed: when the sensitive-topic screen keeps failing, the tutor writes it.
      if (screenDown && prior.n + 1 >= MAX_ERROR_RUNS) {
        await recordRun(tx, {
          windowId,
          captureId,
          decision: null,
          transcribeMs,
          error: code,
          trigger,
          sensitiveBy: "screen_unavailable",
        });
        await routeToDificil(tx, {
          windowId,
          from: ["capturado", "transcrito"],
          tutorId: row.tutor_staff_id,
        });
        return -1;
      }
      await recordRun(tx, {
        windowId,
        captureId,
        decision: null,
        transcribeMs,
        error: code,
        trigger,
      });
      return prior.n + 1;
    });
    if (failures === -1) return { windowId, outcome: "dificil", reason: "screen_unavailable" };
    throw error;
  }
}

/**
 * Draft one capture (idempotent, safe under concurrent calls). Call it right after a
 * capture is stored (e.g. in `after()`), or let the `redactar-capturas` job find it.
 */
export async function processCapture(
  captureId: string,
  options: { trigger?: Trigger } = {},
): Promise<JobOutcome & { result?: ProcessResult }> {
  let result: ProcessResult | undefined;
  const outcome = await runJob(CAPTURE_JOB, captureId, async () => {
    const started = Date.now();
    result = await draftCapture(captureId, options.trigger ?? "capture");
    log.info("drafting.capture", { outcome: result.outcome, ms: Date.now() - started });
    return { outcome: result.outcome, window_id: result.windowId };
  });
  return { ...outcome, result };
}

type StudentWindowRow = {
  window_id: string;
  student_id: string;
  week_id: string;
  status: string;
  stage_variant: string;
  drafted_by: string | null;
  moment: string | null;
  question: string | null;
  capture_id: string | null;
  observed_on: string | null;
  first_name: string;
  section_id: string;
  stage: Stage;
  grade_label: string;
  tutor_staff_id: string | null;
  school_year: number;
  week_number: number;
  week_ends_on: string;
  content_key: string;
};

const STUDENT_WINDOW_SQL = `
  select w.id as window_id, w.student_id, w.week_id, w.status::text as status,
         w.stage_variant::text as stage_variant, w.drafted_by::text as drafted_by, w.moment, w.question,
         w.capture_id, to_char(w.observed_on, 'YYYY-MM-DD') as observed_on,
         s.first_name, s.section_id, sec.stage::text as stage, sec.grade_label, sec.tutor_staff_id,
         wk.school_year, wk.number as week_number, to_char(wk.ends_on, 'YYYY-MM-DD') as week_ends_on,
         md5(coalesce(w.moment, '') || '|' || coalesce(w.question, '')) as content_key
    from public.windows w
    join public.students s on s.id = w.student_id
    join public.sections sec on sec.id = s.section_id
    join public.weeks wk on wk.id = w.week_id
   where w.id = $1`;

async function checkStudentWindow(windowId: string, trigger: Trigger): Promise<ProcessResult> {
  const row = await asSystem("drafting.load", (tx) =>
    tx.maybeOne<StudentWindowRow>(STUDENT_WINDOW_SQL, [windowId]),
  );
  if (!row) throw new Error("window_not_found");
  if (
    row.stage !== "global_secondary" ||
    row.drafted_by !== "student" ||
    row.status !== "borrador" ||
    !row.moment
  ) {
    return { windowId, outcome: "skipped", reason: "not_student_text" };
  }
  const observedOn = row.observed_on ?? row.week_ends_on;
  const records = await asSystem("drafting.load", (tx) =>
    loadRecords(tx, {
      sectionId: row.section_id,
      studentId: row.student_id,
      observedOn,
      schoolYear: row.school_year,
      weekNumber: row.week_number,
    }),
  );
  const existing = await asSystem("drafting.load", (tx) =>
    tx.query<BehindRow>(
      "select kind::text as kind, label, text, source_ref from public.window_behind where window_id = $1 order by position",
      [windowId],
    ),
  );
  const ctx: DraftContext = {
    captureId: null,
    windowId,
    studentId: row.student_id,
    firstName: row.first_name,
    stage: row.stage,
    gradeLabel: row.grade_label,
    sectionId: row.section_id,
    observedOn,
    studentText: { moment: row.moment, question: row.question },
    existingBehind: existing,
    ...records,
  };
  const decision = await decide({
    ctx,
    transcript: [row.moment, row.question].filter(Boolean).join("\n"),
    drafter: getDrafter(),
  });
  return asSystem("drafting.write", async (tx) => {
    if (decision.outcome === "dificil") {
      await recordRun(tx, {
        windowId,
        captureId: null,
        decision,
        transcribeMs: null,
        error: null,
        trigger,
      });
      const moved = await routeToDificil(tx, {
        windowId,
        from: ["borrador"],
        tutorId: row.tutor_staff_id,
      });
      return moved
        ? { windowId, outcome: "dificil" as const }
        : { windowId, outcome: "conflict" as const };
    }
    const ok = await writeContent(tx, {
      windowId,
      decision,
      sectionId: row.section_id,
      studentId: row.student_id,
      expect: { status: "borrador", moment: row.moment, question: row.question },
      draftedBy: "student",
      authorStaffId: null,
      observedOn: null,
    });
    if (!ok) return { windowId, outcome: "conflict" as const };
    await recordRun(tx, {
      windowId,
      captureId: null,
      decision,
      transcribeMs: null,
      error: null,
      trigger,
    });
    return { windowId, outcome: decision.outcome, reason: decision.reason ?? undefined };
  });
}

/**
 * Global Secondary: run the checks on the student's own text (never rewritten). Keyed by
 * the text itself, so an edit by the student is checked again and a retry is not.
 */
export async function processStudentWindow(
  windowId: string,
  options: { trigger?: Trigger } = {},
): Promise<JobOutcome & { result?: ProcessResult }> {
  const key = await asSystem("drafting.load", (tx) =>
    tx.maybeOne<{ k: string }>(
      "select md5(coalesce(moment, '') || '|' || coalesce(question, '')) as k from public.windows where id = $1",
      [windowId],
    ),
  );
  if (!key) throw new Error("window_not_found");
  let result: ProcessResult | undefined;
  const outcome = await runJob(STUDENT_JOB, `${windowId}:${key.k}`, async () => {
    result = await checkStudentWindow(windowId, options.trigger ?? "student");
    return { outcome: result.outcome, window_id: windowId };
  });
  return { ...outcome, result };
}

// ── Review → Drafting: a tutor edited the text ('revisar') ─────────────────────────────
type RevisarRow = {
  request_id: string;
  window_id: string;
  status: string;
  stage_variant: string;
  hash: string;
  first_name: string;
  student_id: string;
  section_id: string;
  stage: Stage;
  moment: string | null;
  question: string | null;
  child_words: string | null;
  tutor_line: string | null;
  transcript: string | null;
};

const REVISAR_SQL = `
  select r.id as request_id, w.id as window_id, w.status::text as status,
         w.stage_variant::text as stage_variant, app.window_content_hash(w) as hash,
         s.first_name, s.id as student_id, s.section_id, sec.stage::text as stage,
         w.moment, w.question, w.child_words, w.tutor_line, c.transcript
    from public.review_requests r
    join public.windows w on w.id = r.window_id
    join public.students s on s.id = w.student_id
    join public.sections sec on sec.id = s.section_id
    left join public.captures c on c.id = w.capture_id
   where r.window_id = $1 and r.kind = 'revisar' and r.resolved_at is null`;

const ZERO_USAGE: DraftUsage = {
  inputTokens: 0,
  outputTokens: 0,
  costUsdMicros: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

/**
 * Resolve the review's 'revisar' request for a window (E4-02 seam). The review already ran
 * the deterministic checks on the tutor's text in the same transaction as the edit; here
 * Drafting runs them again together with its model layer (Drafter.review: nicknames and
 * indirect references) when the drafter has one, replaces the open flags, sets `listo` or
 * `marcado`, records the run, and resolves the request. If the window changed meanwhile
 * (another edit, an approval), nothing is written and the newer request, if any, is the one
 * that counts; a request on a window no longer in review is resolved without changes.
 */
async function resolveRevisar(windowId: string, trigger: Trigger): Promise<ProcessResult> {
  const row = await asSystem("drafting.load", (tx) =>
    tx.maybeOne<RevisarRow>(REVISAR_SQL, [windowId]),
  );
  if (!row) return { windowId, outcome: "skipped", reason: "no_open_request" };
  if (row.stage_variant === "dificil" || !["listo", "marcado"].includes(row.status)) {
    await asSystem("drafting.revisar.moot", (tx) =>
      tx.query(
        "update public.review_requests set resolved_at = $2 where id = $1 and resolved_at is null",
        [row.request_id, getClock().now()],
      ),
    );
    return { windowId, outcome: "skipped", reason: `status_${row.status}` };
  }

  const drafter = getDrafter();
  const modelFlags: CheckFlag[] = [];
  let usage = ZERO_USAGE;
  let promptVersion = "recheck-1";
  let model = drafter.name === "fixture" ? "fixture" : "none";
  if (drafter.review) {
    const behind = await asSystem("drafting.load", (tx) =>
      tx.query<{ kind: string; text: string }>(
        "select kind::text as kind, text from public.window_behind where window_id = $1 order by position",
        [windowId],
      ),
    );
    const roster = await asSystem("drafting.load", (tx) =>
      tx.query<{ first_name: string }>(
        "select first_name from public.students where section_id = $1 and active and id <> $2",
        [row.section_id, row.student_id],
      ),
    );
    try {
      const r = await drafter.review({
        transcript: row.transcript ?? "",
        student: { firstName: row.first_name, stage: row.stage },
        rosterFirstNames: roster.map((x) => x.first_name),
        draft: {
          moment: row.moment,
          question: row.question,
          child_words: row.child_words,
          tutor_line: row.tutor_line,
          behind,
        },
      });
      usage = r.usage;
      promptVersion = `recheck-1+${r.promptVersion}`;
      model = r.model;
      for (const f of r.flags) {
        modelFlags.push({
          check: f.check,
          message: clip(f.message, 160),
          suggestion: f.suggestion ? clip(f.suggestion, 220) : null,
          source: "model",
        });
      }
    } catch {
      // Closed, as in the pipeline: the tutor reads it with that in mind.
      modelFlags.push({
        check: "otro_estudiante",
        message: "No se pudo revisar si nombra a otra persona por un apodo.",
        suggestion: "Lea el momento antes de aprobar: solo debe hablar de este estudiante.",
        source: "rule",
      });
    }
  }

  return asSystem("drafting.revisar", async (tx) => {
    const still = await tx.maybeOne<{ id: string }>(
      `select w.id from public.windows w
        where w.id = $1 and w.status::text = $2 and app.window_content_hash(w) = $3
        for update`,
      [windowId, row.status, row.hash],
    );
    if (!still) return { windowId, outcome: "conflict" as const };
    const flags = sortFlags([...(await recheckWindow(tx, windowId)), ...modelFlags]);
    const outcome = flags.length > 0 ? ("marcado" as const) : ("listo" as const);
    await tx.query(
      "update public.window_flags set resolved_at = now() where window_id = $1 and resolved_at is null",
      [windowId],
    );
    for (const f of flags) {
      await tx.query(
        'insert into public.window_flags (window_id, "check", message, suggestion) values ($1, $2, $3, $4)',
        [windowId, f.check, f.message, f.suggestion],
      );
    }
    if (row.status !== outcome) {
      await tx.query("update public.windows set status = $2 where id = $1", [windowId, outcome]);
    }
    await recordRun(tx, {
      windowId,
      captureId: null,
      decision: {
        outcome,
        content: null,
        flags,
        checks: Object.fromEntries(
          (
            [
              "hecho_concreto",
              "aprendizaje_vinculado",
              "pregunta_abierta",
              "otro_estudiante",
              "tema_sensible",
            ] as const
          ).map((c) => [c, flags.some((f) => f.check === c) ? "fail" : "pass"]),
        ) as Decision["checks"],
        reason: flags[0]?.message ?? null,
        suggestion: flags[0]?.suggestion ?? null,
        sensitive: null,
        injectionFound: false,
        drafterCalled: false,
        droppedRows: 0,
        run: { promptVersion, model, usage, latencyMs: 0 },
      },
      transcribeMs: null,
      error: null,
      trigger,
    });
    await tx.query(
      "update public.review_requests set resolved_at = $2 where id = $1 and resolved_at is null",
      [row.request_id, getClock().now()],
    );
    return { windowId, outcome, reason: flags[0]?.message };
  });
}

/**
 * Re-check a window the tutor edited (the review's 'revisar' request). Keyed by the window's
 * content: the same text is checked once; a new edit is checked again.
 */
export async function processReviewRequest(
  windowId: string,
  options: { trigger?: Trigger } = {},
): Promise<JobOutcome & { result?: ProcessResult }> {
  const key = await asSystem("drafting.load", (tx) =>
    tx.maybeOne<{ k: string }>(
      "select app.window_content_hash(w) as k from public.windows w where w.id = $1",
      [windowId],
    ),
  );
  if (!key) throw new Error("window_not_found");
  let result: ProcessResult | undefined;
  const outcome = await runJob(REVIEW_JOB, `${windowId}:${key.k}`, async () => {
    result = await resolveRevisar(windowId, options.trigger ?? "review");
    return { outcome: result.outcome, window_id: windowId };
  });
  return { ...outcome, result };
}

export interface PendingSummary extends Record<string, unknown> {
  captures: number;
  studentWindows: number;
  reviewRequests: number;
  outcomes: Record<string, number>;
  failed: number;
  released: number;
}

/**
 * The job `redactar-capturas`: release stale claims, then draft every capture waiting
 * (`capturado`, `transcrito`), check every student-written window in `borrador`, and
 * resolve every open 'revisar' request from the review.
 */
export async function processPending(options: { limit?: number } = {}): Promise<PendingSummary> {
  const limit = options.limit ?? 50;
  const { released, captures, studentWindows, reviewRequests } = await asSystem(
    "drafting.sweep",
    async (tx) => {
      const releasedRows = await tx.query(
        `update public.job_runs set status = 'failed', finished_at = now(), error = 'stale_claim'
        where job in ($1, $2, $4) and status = 'running' and started_at < now() - make_interval(mins => $3)
        returning id`,
        [CAPTURE_JOB, STUDENT_JOB, STALE_CLAIM_MINUTES, REVIEW_JOB],
      );
      const caps = await tx.query<{ id: string }>(
        `select c.id from public.windows w join public.captures c on c.id = w.capture_id
        where w.status in ('capturado', 'transcrito') and w.stage_variant <> 'dificil'
          and (select count(*) from public.draft_runs d where d.capture_id = c.id and d.outcome = 'error') < $2
        order by c.created_at limit $1`,
        [limit, MAX_ERROR_RUNS],
      );
      const students = await tx.query<{ id: string }>(
        `select w.id from public.windows w
         join public.students s on s.id = w.student_id
         join public.sections sec on sec.id = s.section_id
        where w.status = 'borrador' and w.drafted_by = 'student' and w.moment is not null
          and sec.stage = 'global_secondary'
        order by w.updated_at limit $1`,
        [limit],
      );
      const revisar = await tx.query<{ window_id: string }>(
        `select window_id from public.review_requests
        where kind = 'revisar' and resolved_at is null order by created_at limit $1`,
        [limit],
      );
      return {
        released: releasedRows.length,
        captures: caps.map((c) => c.id),
        studentWindows: students.map((s) => s.id),
        reviewRequests: revisar.map((r) => r.window_id),
      };
    },
  );

  const outcomes: Record<string, number> = {};
  let failed = 0;
  const count = (o: JobOutcome & { result?: ProcessResult }) => {
    if (o.status === "failed") failed++;
    const k = o.status === "succeeded" ? (o.result?.outcome ?? "done") : o.status;
    outcomes[k] = (outcomes[k] ?? 0) + 1;
  };
  for (const id of captures) count(await processCapture(id, { trigger: "job" }));
  for (const id of studentWindows) count(await processStudentWindow(id, { trigger: "job" }));
  for (const id of reviewRequests) count(await processReviewRequest(id, { trigger: "job" }));
  return {
    captures: captures.length,
    studentWindows: studentWindows.length,
    reviewRequests: reviewRequests.length,
    outcomes,
    failed,
    released,
  };
}

/** Idempotency key of the sweep: one run per Lima minute (a doubled cron call does nothing). */
export function sweepKey(now: Date): string {
  const p = limaParts(now);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}
