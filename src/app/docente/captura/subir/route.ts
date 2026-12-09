import { after } from "next/server";

import { AREA_ROLES, getActor } from "@/lib/auth/guards";
import { CaptureError, isPermanent } from "@/lib/capture/errors";
import { MAX_UPLOAD_BYTES } from "@/lib/capture/rules";
import { saveCapture, signedCaptureMedia } from "@/lib/capture/service";
import { processCapture } from "@/lib/drafting/pipeline";
import { isDemo } from "@/lib/env";
import { errorCode, log } from "@/lib/log";
import { getMediaStore } from "@/lib/ports";
import { requestClock } from "@/lib/request-clock";

export const dynamic = "force-dynamic";

/**
 * Upload endpoint for the capture queue (E2-02). The device posts one capture as multipart
 * form data: `meta` (JSON) and the files `audio`, `photo`, `childAudio`, `drawing`.
 * Idempotent on `meta.clientId`, so the queue retries freely. Answers JSON with a `code`
 * the device maps to Spanish copy; `retry` says whether trying again can help.
 */
const json = (body: Record<string, unknown>, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const STATUS: Record<string, number> = {
  not_signed_in: 401,
  not_staff: 403,
  staff_mismatch: 403,
  student_not_in_section: 403,
  "consent_required: imagen": 403,
  "consent_required: voz": 403,
  dictation_disabled: 403,
  capture_closed: 409,
  no_open_week: 409,
  capture_holiday_week: 409,
};

async function file(form: FormData, name: string): Promise<Uint8Array | null> {
  const value = form.get(name);
  if (!value || typeof value === "string") return null;
  return new Uint8Array(await value.arrayBuffer());
}

export async function POST(request: Request) {
  // Same-origin only (the session cookie is SameSite=Lax; this closes the rest).
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ code: "forbidden_origin", retry: false }, 403);
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_UPLOAD_BYTES) return json({ code: "audio_too_large", retry: false }, 413);

  const actor = await getActor();
  if (actor.kind === "anonymous") return json({ code: "not_signed_in", retry: false }, 401);
  if (actor.kind !== "staff" || !(AREA_ROLES.docente as readonly string[]).includes(actor.role)) {
    return json({ code: "not_staff", retry: false }, 403);
  }

  let form: FormData;
  let meta: unknown;
  try {
    form = await request.formData();
    meta = JSON.parse(String(form.get("meta") ?? ""));
  } catch {
    return json({ code: "input_invalid", retry: false }, 400);
  }

  const clock = await requestClock();
  const media = getMediaStore();
  try {
    const result = await saveCapture(
      actor,
      meta,
      {
        audio: await file(form, "audio"),
        photo: await file(form, "photo"),
        childAudio: await file(form, "childAudio"),
        drawing: await file(form, "drawing"),
      },
      { clock, media, demo: isDemo() },
    );
    const urls = await signedCaptureMedia(actor, result.captureId, media);
    log.info("capture.saved", { duplicate: result.duplicate, window: result.windowStatus });
    if (!result.duplicate) {
      // Drafting starts once the teacher has the answer; the redactar-capturas sweep catches
      // anything this misses (after() is best effort). Idempotent per capture.
      const captureId = result.captureId;
      after(async () => {
        try {
          await processCapture(captureId, { trigger: "capture" });
        } catch (error) {
          log.error("capture.draft_after.failed", error);
        }
      });
    }
    return json({ ok: true, ...result, audioUrl: urls?.audio ?? null }, 200);
  } catch (error) {
    if (error instanceof CaptureError) {
      return json({ code: error.code, retry: !isPermanent(error.code) }, STATUS[error.code] ?? 422);
    }
    log.error("capture.upload.failed", error, { code: errorCode(error) });
    return json({ code: "upload_failed", retry: true }, 500);
  }
}
