import { z } from "zod";

import { consentedGuardianOrNull } from "@/lib/consent/guard";
import {
  createReply,
  MAX_AUDIO_BYTES,
  replyFormSchema,
  type ReplyError,
} from "@/lib/family/replies";

/**
 * POST a family reply (E7-01 voice, E7-02 text). multipart/form-data:
 *   kind=voz|texto, mapa=0|1, text (texto), audio + seconds (voz).
 * Same-origin only; the guardian is re-checked here and the database decides the rest.
 * Another family's window and a missing one answer the same 404.
 */
const STATUS: Record<ReplyError | "origen", number> = {
  sesion: 401,
  no_encontrada: 404,
  datos_invalidos: 400,
  audio_invalido: 400,
  audio_largo: 413,
  consentimiento_voz: 403,
  error: 500,
  origen: 403,
};

const fail = (error: ReplyError | "origen") =>
  Response.json(
    { ok: false, error },
    { status: STATUS[error], headers: { "Cache-Control": "private, no-store" } },
  );

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // CSRF: the session cookie is SameSite=Lax; also refuse any cross-origin POST.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return fail("origen");

  const actor = await consentedGuardianOrNull();
  if (!actor) return fail("sesion");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return fail("no_encontrada");

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_AUDIO_BYTES + 64_000) return fail("audio_largo");
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("datos_invalidos");
  }
  const kind = form.get("kind");
  const parsed = replyFormSchema.safeParse(
    kind === "voz"
      ? { kind, seconds: Number(form.get("seconds")), mapa: form.get("mapa") === "1" }
      : { kind, text: form.get("text"), mapa: form.get("mapa") === "1" },
  );
  if (!parsed.success) return fail("datos_invalidos");

  let audio: { bytes: Uint8Array; type: string } | null = null;
  if (parsed.data.kind === "voz") {
    const file = form.get("audio");
    if (!(file instanceof File)) return fail("audio_invalido");
    if (file.size > MAX_AUDIO_BYTES) return fail("audio_largo");
    audio = { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type };
  }

  const result = await createReply(actor, id.data, parsed.data, audio);
  if (!result.ok) return fail(result.error);
  return Response.json(
    { ok: true, id: result.id },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
}
