import { z } from "zod";

import { asSystem, withActor } from "@/lib/db";
import type { MediaStore } from "@/lib/ports/media";
import { log, errorCode } from "@/lib/log";

import type { StaffActor } from "./actor";

/**
 * Retention (D-10, L-04). The policy is a placeholder until counsel confirms it: capture
 * audio is deleted N days after recording (default 90). The job runs in simulation by
 * default and only reports what it would delete; it deletes only when an admin has
 * switched it on after recording counsel's confirmation. Idempotent (runJob key = Lima
 * date; a capture without audio is skipped) and logged (job_runs.detail, audit_log).
 *
 * Windows of withdrawn students (D-10: kept for the student's time plus one year) are
 * counted, not deleted: windows are append-only by design, and their deletion procedure is
 * part of L-04.
 */

export interface RetentionSettings {
  captureAudioDays: number;
  mode: "simulacion" | "activo";
  legalConfirmedAt: Date | null;
  legalConfirmedBy: string | null;
  updatedAt: Date;
}

export async function getRetention(actor: StaffActor, now: Date) {
  return withActor(actor, async (tx) => {
    const s = await tx.one<{
      capture_audio_days: number;
      mode: RetentionSettings["mode"];
      legal_confirmed_at: Date | null;
      confirmer: string | null;
      updated_at: Date;
    }>(
      `select r.capture_audio_days, r.mode, r.legal_confirmed_at, r.updated_at,
              (select s.display_name from public.staff s where s.id = r.legal_confirmed_by) as confirmer
         from public.retention_settings r`,
    );
    const cutoff = new Date(now.getTime() - s.capture_audio_days * 86_400_000);
    const due = await tx.one<{ n: number }>("select app.retention_capture_audio_due($1) as n", [
      cutoff,
    ]);
    const withdrawn = await tx.one<{ n: number }>(
      "select count(*)::int as n from public.students where withdrawn_at is not null and withdrawn_at < $1",
      [new Date(now.getTime() - 365 * 86_400_000)],
    );
    const runs = await tx.query<{
      status: string;
      idempotency_key: string;
      finished_at: Date | null;
      detail: Record<string, unknown>;
    }>(
      `select status, idempotency_key, finished_at, detail from public.job_runs
        where job = $1 order by started_at desc limit 10`,
      [RETENTION_JOB],
    );
    return {
      settings: {
        captureAudioDays: s.capture_audio_days,
        mode: s.mode,
        legalConfirmedAt: s.legal_confirmed_at,
        legalConfirmedBy: s.confirmer,
        updatedAt: s.updated_at,
      } satisfies RetentionSettings,
      dueNow: due.n,
      withdrawnOverOneYear: withdrawn.n,
      runs,
    };
  });
}

export const retentionUpdateSchema = z
  .object({
    captureAudioDays: z.coerce.number().int().min(1).max(3650),
    mode: z.enum(["simulacion", "activo"]),
    legalConfirmed: z.boolean(),
  })
  .refine((v) => v.mode === "simulacion" || v.legalConfirmed, {
    message: "Para borrar de verdad, confirme que la asesoría legal aprobó el plazo.",
    path: ["legalConfirmed"],
  });

export async function updateRetention(
  actor: StaffActor,
  input: z.input<typeof retentionUpdateSchema>,
  now: Date,
) {
  const v = retentionUpdateSchema.parse(input);
  await withActor(actor, (tx) =>
    tx.query(
      `update public.retention_settings
          set capture_audio_days = $1, mode = $2,
              legal_confirmed_at = case when $3 then coalesce(legal_confirmed_at, $4) else null end,
              legal_confirmed_by = case when $3 then coalesce(legal_confirmed_by, $5) else null end`,
      [v.captureAudioDays, v.mode, v.legalConfirmed, now, actor.id],
    ),
  );
}

export const RETENTION_JOB = "retencion-audio";

/** The job body (asSystem: no person is asking). */
export async function runCaptureAudioRetention(
  now: Date,
  media: MediaStore,
  options: { limit?: number } = {},
): Promise<Record<string, unknown>> {
  const limit = options.limit ?? 500;
  const { mode, days, due } = await asSystem("admin.retention.scan", async (tx) => {
    const s = await tx.one<{ capture_audio_days: number; mode: "simulacion" | "activo" }>(
      "select capture_audio_days, mode from public.retention_settings",
    );
    const cutoff = new Date(now.getTime() - s.capture_audio_days * 86_400_000);
    const rows = await tx.query<{ id: string; audio_path: string }>(
      `select id, audio_path from public.captures
        where audio_path is not null and created_at < $1 order by created_at limit $2`,
      [cutoff, limit],
    );
    return { mode: s.mode, days: s.capture_audio_days, due: rows };
  });
  if (mode === "simulacion") {
    return { mode, days, wouldDelete: due.length, deleted: 0 };
  }
  let deleted = 0;
  let failed = 0;
  for (const c of due) {
    try {
      await media.delete(c.audio_path);
      await asSystem("admin.retention.capture_audio", (tx) =>
        tx.query(
          "update public.captures set audio_path = null, audio_seconds = null where id = $1 and audio_path = $2",
          [c.id, c.audio_path],
        ),
      );
      deleted += 1;
    } catch (error) {
      failed += 1;
      log.warn("retention.capture_audio.failed", { captureId: c.id, errorCode: errorCode(error) });
    }
  }
  return { mode, days, wouldDelete: due.length, deleted, failed };
}
