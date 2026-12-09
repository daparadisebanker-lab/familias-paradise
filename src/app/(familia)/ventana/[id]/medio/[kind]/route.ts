import { z } from "zod";

import { getActor } from "@/lib/auth/guards";
import {
  clampWidth,
  isMediaKind,
  negotiateFormat,
  privateMediaHeaders,
  renderImage,
  verifyFamilyMediaUrl,
} from "@/lib/family/media";
import { loadWindowMediaPath } from "@/lib/family/queries";
import { errorCode, log } from "@/lib/log";
import { getMediaStore } from "@/lib/ports";

/**
 * Private media of a family window (E6-06). Two locks: a short-lived signature minted by
 * the page, and a row-level-security read as the signed-in guardian. Anything wrong is
 * the same bare 404, so an id or a key reveals nothing.
 */
const notFound = () =>
  new Response("Not Found", {
    status: 404,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const { id, kind } = await params;
  const url = new URL(request.url);
  const exp = Number(url.searchParams.get("exp"));
  const sig = url.searchParams.get("sig") ?? "";
  if (!z.uuid().safeParse(id).success || !isMediaKind(kind)) return notFound();
  // Real time, not the demo clock: a signature must expire in the real world.
  if (!verifyFamilyMediaUrl(id, kind, exp, sig, new Date())) return notFound();

  const actor = await getActor();
  if (actor.kind !== "guardian") return notFound();
  const path = await loadWindowMediaPath(actor, id, kind);
  if (!path) return notFound();
  const object = await getMediaStore().get(path);
  if (!object) return notFound();

  if (kind === "foto" || kind === "dibujo") {
    const width = clampWidth(Number(url.searchParams.get("w")) || null);
    const format = negotiateFormat(request.headers.get("accept"));
    try {
      const out = await renderImage(path, object.bytes, width, format);
      return new Response(new Uint8Array(out.bytes), {
        headers: privateMediaHeaders(out.contentType, out.bytes.byteLength),
      });
    } catch (error) {
      log.error("family.media.render_failed", { code: errorCode(error) });
      return notFound();
    }
  }

  // Audio: honour Range (Safari plays <audio> only with 206 responses).
  const total = object.bytes.byteLength;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : total - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : total - 1;
    start = Math.max(0, start);
    end = Math.min(end, total - 1);
    if (start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
    }
    const headers = privateMediaHeaders(object.contentType, end - start + 1);
    headers.set("Content-Range", `bytes ${start}-${end}/${total}`);
    headers.set("Accept-Ranges", "bytes");
    return new Response(new Uint8Array(object.bytes.slice(start, end + 1)), {
      status: 206,
      headers,
    });
  }
  const headers = privateMediaHeaders(object.contentType, total);
  headers.set("Accept-Ranges", "bytes");
  return new Response(new Uint8Array(object.bytes), { headers });
}
