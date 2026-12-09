import "server-only";

import { z } from "zod";

import { withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage, WindowStatus } from "@/lib/domain/enums";
import { canTransition } from "@/lib/domain/window-state";
import { limaDateKey } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import type { Clock, MediaStore } from "@/lib/ports";

import { CaptureError, codeFromDatabase } from "./errors";
import { cleanImage, silentWav, validateAudio, type ValidAudio } from "./media";
import { CLIENT_ID, DICTATION_LIMITS, RECORDED_AT_MAX_AGE_MS, RECORDED_AT_SKEW_MS } from "./rules";
import { weekStateAt } from "./week";

/**
 * Saving one capture (E2-01, E2-05, E2-06, E2-07). The seam this area produces:
 *
 *   a `captures` row (audio path, optional photo path, student, staff, observed_on, week)
 *   and the student's window for that week moved `sin_momento → capturado` through the
 *   state machine (or created as `capturado`), with `windows.capture_id` pointing at it.
 *
 * The upload route then starts drafting for it (`processCapture` in `after()`); the
 * `redactar-capturas` sweep is the safety net. A capture that answers an open 'regrabar'
 * request (the review asked for a new recording) resolves it in the teacher's own name and
 * sends the window back to `capturado`, so the new recording is drafted again.
 *
 * Every read and write runs under withActor, so row-level security decides whether this
 * teacher may capture for this student; the database triggers enforce consent and the photo
 * rule again whoever writes. Retries with the same client id return the first result.
 */

export const captureMetaSchema = z.object({
  clientId: z.string().regex(CLIENT_ID),
  studentId: z.uuid(),
  /** The staff id the device recorded under; must equal the signed-in actor. */
  staffId: z.uuid(),
  recordedAt: z.iso.datetime({ offset: true }),
  audioSeconds: z.coerce.number().min(0).max(120),
  audioMime: z.string().max(80),
  photoConfirmed: z.boolean().default(false),
  childAudioSeconds: z.coerce.number().min(0).max(120).optional(),
  childAudioMime: z.string().max(80).optional(),
  drawingConfirmed: z.boolean().default(false),
  /** Demo mode only: typed dictation standing in for the recording. */
  dictation: z.string().trim().min(DICTATION_LIMITS.min).max(DICTATION_LIMITS.max).optional(),
});
export type CaptureMeta = z.infer<typeof captureMetaSchema>;

export interface CaptureFiles {
  audio?: Uint8Array | null;
  photo?: Uint8Array | null;
  childAudio?: Uint8Array | null;
  drawing?: Uint8Array | null;
}

export interface SaveCaptureDeps {
  clock: Clock;
  media: MediaStore;
  /** isDemo(): demo dictation is refused when false. */
  demo: boolean;
}

export interface SaveCaptureResult {
  captureId: string;
  duplicate: boolean;
  windowStatus: string | null;
  /** A photo was sent but not confirmed, so it was not kept (spec §13). */
  photoDropped: boolean;
  drawingDropped: boolean;
  hasPhoto: boolean;
}

interface StudentRow {
  id: string;
  stage: Stage;
  first_name: string;
  section_id: string;
  [key: string]: unknown;
}

async function existing(tx: Tx, clientId: string) {
  return tx.maybeOne<{ id: string; staff_id: string; photo_path: string | null }>(
    "select id, staff_id, photo_path from public.captures where client_capture_id = $1",
    [clientId],
  );
}

async function windowStatus(tx: Tx, studentId: string, weekId: string) {
  const w = await tx.maybeOne<{ status: string }>(
    "select status from public.windows where student_id = $1 and week_id = $2",
    [studentId, weekId],
  );
  return w?.status ?? null;
}

export async function saveCapture(
  actor: Actor,
  rawMeta: unknown,
  files: CaptureFiles,
  deps: SaveCaptureDeps,
): Promise<SaveCaptureResult> {
  if (actor.kind === "anonymous") throw new CaptureError("not_signed_in");
  if (actor.kind !== "staff") throw new CaptureError("not_staff");
  const parsed = captureMetaSchema.safeParse(rawMeta);
  if (!parsed.success) throw new CaptureError("input_invalid");
  const meta = parsed.data;
  if (meta.staffId !== actor.id) throw new CaptureError("staff_mismatch");
  if (meta.dictation !== undefined && !deps.demo) throw new CaptureError("dictation_disabled");

  const now = deps.clock.now();
  const recordedAt = new Date(meta.recordedAt);
  if (
    recordedAt.getTime() > now.getTime() + RECORDED_AT_SKEW_MS ||
    recordedAt.getTime() < now.getTime() - RECORDED_AT_MAX_AGE_MS
  ) {
    throw new CaptureError("recorded_at_invalid");
  }

  // 1. Read under the teacher's own rights: retry, student, week, consent.
  const pre = await withActor(actor, async (tx) => {
    const prior = await existing(tx, meta.clientId);
    if (prior) return { prior } as const;
    const student = await tx.maybeOne<StudentRow>(
      `select st.id, st.first_name, st.section_id, s.stage
         from public.students st join public.sections s on s.id = st.section_id
        where st.id = $1 and st.section_id in (select app.my_section_ids())`,
      [meta.studentId],
    );
    if (!student) throw new CaptureError("student_not_in_section");
    const week = await weekStateAt(tx, recordedAt);
    if (week.kind === "none") throw new CaptureError("no_open_week");
    if (week.kind === "holiday") throw new CaptureError("capture_holiday_week");
    if (week.kind === "closed") throw new CaptureError("capture_closed");
    const consent = await tx.one<{ imagen: boolean; voz: boolean }>(
      "select app.student_has_consent($1, 'imagen') as imagen, app.student_has_consent($1, 'voz') as voz",
      [student.id],
    );
    return { prior: null, student, week: week.week, consent } as const;
  });

  if (pre.prior) {
    if (pre.prior.staff_id !== actor.id) throw new CaptureError("staff_mismatch");
    const status = await withActor(actor, async (tx) => {
      const row = await tx.one<{ student_id: string; week_id: string }>(
        "select student_id, week_id from public.captures where id = $1",
        [pre.prior.id],
      );
      return windowStatus(tx, row.student_id, row.week_id);
    });
    return {
      captureId: pre.prior.id,
      duplicate: true,
      windowStatus: status,
      photoDropped: false,
      drawingDropped: false,
      hasPhoto: pre.prior.photo_path !== null,
    };
  }

  const { student, week, consent } = pre;
  const earlyYears = student.stage === "early_years";

  // 2. Validate media before anything is stored.
  let audio: ValidAudio;
  let dictationText: string | null = null;
  if (meta.dictation !== undefined) {
    dictationText = meta.dictation;
    const seconds = Math.min(30, Math.max(3, Math.round(meta.dictation.length / 15)));
    audio = validateAudio(silentWav(seconds), "audio/wav", seconds, { allowWav: true });
  } else {
    if (!files.audio) throw new CaptureError("audio_empty");
    audio = validateAudio(files.audio, meta.audioMime, meta.audioSeconds);
  }

  // The photo rule (E2-05): without image consent nothing is accepted; without the explicit
  // confirmation the capture is kept and the photo is not.
  let photo: Uint8Array | null = null;
  let photoDropped = false;
  if (files.photo && files.photo.byteLength > 0) {
    if (!consent.imagen) throw new CaptureError("consent_required: imagen");
    if (meta.photoConfirmed) photo = (await cleanImage(files.photo)).bytes;
    else photoDropped = true;
  }

  let childAudio: ValidAudio | null = null;
  if (files.childAudio && files.childAudio.byteLength > 0) {
    if (!earlyYears) throw new CaptureError("capture_early_years_only");
    if (!consent.voz) throw new CaptureError("consent_required: voz");
    childAudio = validateAudio(
      files.childAudio,
      meta.childAudioMime ?? "",
      meta.childAudioSeconds ?? 0,
    );
  }

  let drawing: Uint8Array | null = null;
  let drawingDropped = false;
  if (files.drawing && files.drawing.byteLength > 0) {
    if (!earlyYears) throw new CaptureError("capture_early_years_only");
    if (meta.drawingConfirmed) drawing = (await cleanImage(files.drawing)).bytes;
    else drawingDropped = true;
  }

  // 3. Store media under keys derived from the client id (a retry overwrites, never adds).
  const base = `capturas/${week.id}/${meta.clientId}`;
  const keys = {
    audio: `${base}/voz.${audio.extension}`,
    photo: photo ? `${base}/foto.webp` : null,
    childAudio: childAudio ? `${base}/sus-palabras.${childAudio.extension}` : null,
    drawing: drawing ? `${base}/dibujo.webp` : null,
  };
  const written: string[] = [];
  const put = async (key: string, bytes: Uint8Array, type: string) => {
    await deps.media.put(key, bytes, type);
    written.push(key);
  };
  try {
    await put(keys.audio, audio.bytes, audio.mime);
    if (dictationText !== null) {
      // The Transcriber fixture reads this sidecar: typed dictation reaches drafting through
      // exactly the path a recording does.
      await put(
        `${keys.audio}.transcript.txt`,
        new TextEncoder().encode(dictationText),
        "text/plain",
      );
    }
    if (keys.photo && photo) await put(keys.photo, photo, "image/webp");
    if (keys.childAudio && childAudio)
      await put(keys.childAudio, childAudio.bytes, childAudio.mime);
    if (keys.drawing && drawing) await put(keys.drawing, drawing, "image/webp");

    // 4. The record and the window, in one transaction as the teacher.
    return await withActor(actor, async (tx) => {
      const inserted = await tx.maybeOne<{ id: string }>(
        `insert into public.captures
           (student_id, staff_id, week_id, client_capture_id, audio_path, audio_seconds, audio_mime,
            photo_path, photo_only_this_student, child_audio_path, child_audio_seconds,
            drawing_path, drawing_only_child_work, observed_on, client_recorded_at, source)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         on conflict (client_capture_id) do nothing
         returning id`,
        [
          student.id,
          actor.id,
          week.id,
          meta.clientId,
          keys.audio,
          Math.max(0.5, Math.round(audio.seconds * 100) / 100),
          audio.mime,
          keys.photo,
          keys.photo !== null,
          keys.childAudio,
          childAudio ? Math.max(0.5, Math.round(childAudio.seconds * 100) / 100) : null,
          keys.drawing,
          keys.drawing !== null,
          limaDateKey(recordedAt),
          recordedAt,
          dictationText !== null ? "dictado_demo" : "voz",
        ],
      );
      if (!inserted) {
        // Lost a race with a concurrent retry of the same capture: report the winner.
        const prior = await existing(tx, meta.clientId);
        if (!prior || prior.staff_id !== actor.id) throw new CaptureError("staff_mismatch");
        return {
          captureId: prior.id,
          duplicate: true,
          windowStatus: await windowStatus(tx, student.id, week.id),
          photoDropped: false,
          drawingDropped: false,
          hasPhoto: prior.photo_path !== null,
        };
      }
      const status = await attachToWindow(tx, inserted.id, student, week.id, actor.id, now);
      return {
        captureId: inserted.id,
        duplicate: false,
        windowStatus: status,
        photoDropped,
        drawingDropped,
        hasPhoto: keys.photo !== null,
      };
    });
  } catch (error) {
    // Nothing half-saved: media written for a capture the database refused is removed.
    await Promise.all(written.map((k) => deps.media.delete(k).catch(() => undefined)));
    if (error instanceof CaptureError) throw error;
    const mapped = codeFromDatabase(error);
    if (mapped) throw new CaptureError(mapped);
    log.error("capture.save.failed", error, { code: errorCode(error) });
    throw error;
  }
}

/**
 * Move the student's window for the week to `capturado` (spec §3). Only a window that has
 * no moment yet is moved; a window already further along keeps its state, and the capture
 * stays on record for the tutor, unless the review asked for this recording: then the open
 * 'regrabar' request is resolved and the window restarts from `capturado` with the new
 * capture (an approved window first goes back to `borrador`: its approval is void). A window
 * still waiting for transcription points at the newest capture.
 */
async function attachToWindow(
  tx: Tx,
  captureId: string,
  student: StudentRow,
  weekId: string,
  staffId: string,
  now: Date,
): Promise<string> {
  const window = await tx.maybeOne<{ id: string; status: WindowStatus; stage_variant: string }>(
    "select id, status, stage_variant from public.windows where student_id = $1 and week_id = $2 for update",
    [student.id, weekId],
  );
  if (!window) {
    const created = await tx.one<{ status: string }>(
      `insert into public.windows (student_id, week_id, stage_variant, status, capture_id)
       values ($1, $2, $3, 'capturado', $4) returning status`,
      [student.id, weekId, student.stage, captureId],
    );
    return created.status;
  }
  const answered = await tx.query<{ id: string }>(
    `update public.review_requests set resolved_at = $3, resolved_by = $4
      where window_id = $1 and kind = 'regrabar' and resolved_at is null and student_id = $2
      returning id`,
    [window.id, student.id, now, staffId],
  );
  if (window.status === "sin_momento" && canTransition("sin_momento", "capturado")) {
    const moved = await tx.one<{ status: string }>(
      "update public.windows set status = 'capturado', capture_id = $2 where id = $1 returning status",
      [window.id, captureId],
    );
    return moved.status;
  }
  if (window.status === "capturado") {
    await tx.query("update public.windows set capture_id = $2 where id = $1", [
      window.id,
      captureId,
    ]);
    return window.status;
  }
  if (
    answered.length > 0 &&
    window.stage_variant !== "dificil" &&
    RERECORDABLE.has(window.status)
  ) {
    if (!canTransition(window.status, "capturado")) {
      // aprobado / programado / fallido → borrador (the approval no longer applies).
      await tx.query("update public.windows set status = 'borrador' where id = $1", [window.id]);
    }
    const moved = await tx.one<{ status: string }>(
      "update public.windows set status = 'capturado', capture_id = $2 where id = $1 returning status",
      [window.id, captureId],
    );
    return moved.status;
  }
  return window.status;
}

/** Windows a re-recording may restart: not delivered, not withdrawn, not a hard week. */
const RERECORDABLE: ReadonlySet<WindowStatus> = new Set([
  "borrador",
  "marcado",
  "listo",
  "aprobado",
  "programado",
  "fallido",
]);

/**
 * Short-lived signed URLs (E2-07) for a capture's media, minted only after the capture was
 * read under the caller's own rights: a teacher outside the section gets nothing.
 */
export async function signedCaptureMedia(
  actor: Actor,
  captureId: string,
  media: MediaStore,
): Promise<{ audio: string | null; photo: string | null } | null> {
  const row = await withActor(actor, (tx) =>
    tx.maybeOne<{ audio_path: string | null; photo_path: string | null }>(
      "select audio_path, photo_path from public.captures where id = $1",
      [captureId],
    ),
  );
  if (!row) return null;
  return {
    // Signed against real time: the media route checks expiry against the server clock.
    audio: row.audio_path ? media.signedUrl(row.audio_path) : null,
    photo: row.photo_path ? media.signedUrl(row.photo_path) : null,
  };
}
