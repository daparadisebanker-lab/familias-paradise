import "server-only";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import type { Actor } from "@/lib/db";
import { withActor } from "@/lib/db";
import { LIMITS, text } from "@/lib/domain/schemas";
import { errorCode, log } from "@/lib/log";
import { getMediaStore, getTranscriber } from "@/lib/ports";

/**
 * The family reply (E7-01 voice, E7-02 text). Stored as a `replies` row for the tutor;
 * audio goes to the private MediaStore and is transcribed through the Transcriber port.
 * The database decides who may reply (replies_guard, RLS) and refuses a voice reply
 * without the guardian's voice consent (replies_voice_consent, migration 0600).
 */
export const MAX_AUDIO_BYTES = 2_000_000;
const MIN_AUDIO_BYTES = 1_000;
const TRANSCRIBE_TIMEOUT_MS = 8_000;

export const REPLY_AUDIO_TYPES = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
} as const;
type AudioType = keyof typeof REPLY_AUDIO_TYPES;

export type ReplyError =
  | "sesion"
  | "no_encontrada"
  | "datos_invalidos"
  | "audio_invalido"
  | "audio_largo"
  | "consentimiento_voz"
  | "error";

export const replyFormSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("texto"),
    text: text(LIMITS.replyText),
    mapa: z.boolean(),
  }),
  z.object({
    kind: z.literal("voz"),
    seconds: z
      .number()
      .positive()
      .max(LIMITS.replySeconds + 0.5),
    mapa: z.boolean(),
  }),
]);

/** Base MIME type without codec parameters ("audio/webm;codecs=opus" → "audio/webm"). */
export function baseAudioType(type: string): AudioType | null {
  const base = type.split(";")[0]!.trim().toLowerCase();
  return base in REPLY_AUDIO_TYPES ? (base as AudioType) : null;
}

/** The bytes look like the container they claim to be (never trust the MIME type alone). */
export function audioLooksValid(type: AudioType, bytes: Uint8Array): boolean {
  const at = (i: number, ...b: number[]) => b.every((v, k) => bytes[i + k] === v);
  const ascii = (i: number, s: string) => at(i, ...[...s].map((c) => c.charCodeAt(0)));
  switch (type) {
    case "audio/webm":
      return at(0, 0x1a, 0x45, 0xdf, 0xa3);
    case "audio/ogg":
      return ascii(0, "OggS");
    case "audio/mp4":
      return ascii(4, "ftyp");
    case "audio/aac":
      return bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xf0) === 0xf0;
    case "audio/mpeg":
      return ascii(0, "ID3") || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0);
  }
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function mapDbError(error: unknown): ReplyError {
  const message = (error as Error).message ?? "";
  if (message.includes("consent_required: voz")) return "consentimiento_voz";
  if (
    /permission denied|row-level security|reply_window_not_delivered|guardian_not_verified/.test(
      message,
    )
  )
    return "no_encontrada";
  return "error";
}

/**
 * Store a reply for the tutor. Reads the window as the guardian first (another family's
 * window and a missing one give the same "no_encontrada"), then stores the audio, then
 * inserts the row as the guardian. If the insert is refused the audio is deleted.
 */
export async function createReply(
  actor: Actor,
  windowId: string,
  input: z.infer<typeof replyFormSchema>,
  audio: { bytes: Uint8Array; type: string } | null,
): Promise<{ ok: true; id: string } | { ok: false; error: ReplyError }> {
  if (actor.kind !== "guardian") return { ok: false, error: "sesion" };
  const visible = await withActor(actor, (tx) =>
    tx.maybeOne<{ voice: boolean }>(
      `select exists (select 1 from public.consents c
                       where c.guardian_id = $2 and c.student_id = w.student_id
                         and c.kind = 'voz' and c.revoked_at is null) as voice
         from public.windows w
        where w.id = $1 and w.status in ('entregado', 'abierto', 'respondido')`,
      [windowId, actor.id],
    ),
  );
  if (!visible) return { ok: false, error: "no_encontrada" };

  let audioPath: string | null = null;
  let transcript: string | null = null;
  if (input.kind === "voz") {
    if (!visible.voice) return { ok: false, error: "consentimiento_voz" };
    if (!audio) return { ok: false, error: "audio_invalido" };
    const type = baseAudioType(audio.type);
    if (!type) return { ok: false, error: "audio_invalido" };
    if (audio.bytes.byteLength > MAX_AUDIO_BYTES) return { ok: false, error: "audio_largo" };
    if (audio.bytes.byteLength < MIN_AUDIO_BYTES || !audioLooksValid(type, audio.bytes))
      return { ok: false, error: "audio_invalido" };
    audioPath = `respuestas/${windowId}/${randomUUID()}.${REPLY_AUDIO_TYPES[type]}`;
    await getMediaStore().put(audioPath, audio.bytes, type);
    try {
      const result = await withTimeout(
        getTranscriber().transcribe({ audioPath, mimeType: type, language: "es-PE" }),
        TRANSCRIBE_TIMEOUT_MS,
      );
      transcript = result?.text.slice(0, 2000) || null;
    } catch (error) {
      // The tutor still gets the audio; the transcript can be added later.
      log.warn("family.reply.transcribe_failed", { code: errorCode(error) });
    }
  }

  try {
    const row = await withActor(actor, (tx) =>
      tx.one<{ id: string }>(
        `insert into public.replies (window_id, guardian_id, audio_path, audio_seconds, transcript, text, mapa_agreement)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [
          windowId,
          actor.id,
          audioPath,
          input.kind === "voz" ? Math.round(input.seconds * 100) / 100 : null,
          transcript,
          input.kind === "texto" ? input.text : null,
          input.mapa,
        ],
      ),
    );
    log.info("family.reply.created", { kind: input.kind });
    return { ok: true, id: row.id };
  } catch (error) {
    if (audioPath)
      await getMediaStore()
        .delete(audioPath)
        .catch(() => undefined);
    const code = mapDbError(error);
    if (code === "error") log.error("family.reply.failed", { code: errorCode(error) });
    return { ok: false, error: code };
  }
}

/** A guardian asks for a conversation, or accepts the tutor's proposal (E6-04, E6-10). */
export async function createConversationRequest(
  actor: Actor,
  windowId: string,
  kind: "conversacion" | "acepta_propuesta",
): Promise<boolean> {
  if (actor.kind !== "guardian") return false;
  try {
    await withActor(actor, async (tx) => {
      const w = await tx.maybeOne<{ student_id: string }>(
        "select student_id from public.windows where id = $1 and status in ('entregado', 'abierto', 'respondido')",
        [windowId],
      );
      if (!w) throw new Error("not_found");
      await tx.query(
        `insert into public.conversation_requests (window_id, student_id, guardian_id, kind)
         values ($1, $2, $3, $4) on conflict (window_id, guardian_id, kind) do nothing`,
        [windowId, w.student_id, actor.id, kind],
      );
    });
    log.info("family.conversation_request", { kind });
    return true;
  } catch (error) {
    log.warn("family.conversation_request_refused", { code: errorCode(error) });
    return false;
  }
}
