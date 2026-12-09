import "server-only";

import sharp from "sharp";

import { signMediaKey, verifyMediaSignature } from "@/lib/ports/media";

/**
 * Private media of a family window (E6-06). The page mints a short-lived signed URL only
 * after it read the window under withActor; the route handler checks the signature AND
 * reads the window again as the signed-in guardian, so a leaked URL is useless to anyone
 * else. Images are resized to the device width and sent as AVIF or WebP.
 *
 * URL: /ventana/<windowId>/medio/<kind>?exp=…&sig=…[&w=…]
 *   kind = foto | dibujo | voz | respuesta-<replyId>
 */
export const MEDIA_TTL_SECONDS = 600;
/** Widths the image route renders (CSS px × DPR of common phones, tablet and desktop). */
export const IMAGE_WIDTHS = [320, 390, 480, 640, 780, 960, 1120] as const;
const KIND = /^(foto|dibujo|voz|respuesta-[0-9a-f-]{36})$/;

export type MediaKind = "foto" | "dibujo" | "voz" | `respuesta-${string}`;

export function isMediaKind(kind: string): kind is MediaKind {
  return KIND.test(kind);
}

const signingKey = (windowId: string, kind: string) => `familia/${windowId}/${kind}`;

export function familyMediaUrl(windowId: string, kind: MediaKind, now: Date): string {
  const exp = Math.floor(now.getTime() / 1000) + MEDIA_TTL_SECONDS;
  const sig = signMediaKey(signingKey(windowId, kind), exp);
  return `/ventana/${windowId}/medio/${kind}?exp=${exp}&sig=${sig}`;
}

export function verifyFamilyMediaUrl(
  windowId: string,
  kind: string,
  exp: number,
  sig: string,
  now: Date,
): boolean {
  return verifyMediaSignature(signingKey(windowId, kind), exp, sig, now);
}

/** srcset for an image URL: every rendered width, so the browser picks the device width. */
export function imageSrcSet(url: string): string {
  return IMAGE_WIDTHS.map((w) => `${url}&w=${w} ${w}w`).join(", ");
}

/** Nearest rendered width at or above the request (capped at the largest). */
export function clampWidth(requested: number | null): number {
  if (!requested || !Number.isFinite(requested)) return 780;
  return IMAGE_WIDTHS.find((w) => w >= requested) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1]!;
}

export type ImageFormat = "avif" | "webp" | "jpeg";

export function negotiateFormat(accept: string | null): ImageFormat {
  const a = accept ?? "";
  if (a.includes("image/avif")) return "avif";
  if (a.includes("image/webp")) return "webp";
  return "jpeg";
}

const CONTENT_TYPE: Record<ImageFormat, string> = {
  avif: "image/avif",
  webp: "image/webp",
  jpeg: "image/jpeg",
};

/**
 * In-process cache of rendered variants. Delivered window content never changes (the
 * database locks it), so a variant keyed by storage path, width and format stays valid.
 * Every hit is still behind the signature and the row-level-security read.
 */
const CACHE_MAX = 64;
const cache = new Map<string, { bytes: Uint8Array; contentType: string }>();

export async function renderImage(
  path: string,
  source: Uint8Array,
  width: number,
  format: ImageFormat,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  const key = `${path}|${width}|${format}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  let pipeline = sharp(source, { failOn: "error" })
    .rotate()
    .resize({ width, withoutEnlargement: true });
  // Metadata (EXIF, location) is dropped by default; never keep it.
  pipeline =
    format === "avif"
      ? pipeline.avif({ quality: 52, effort: 4 })
      : format === "webp"
        ? pipeline.webp({ quality: 74 })
        : pipeline.jpeg({ quality: 78, mozjpeg: true });
  const out = {
    bytes: new Uint8Array(await pipeline.toBuffer()),
    contentType: CONTENT_TYPE[format],
  };
  cache.set(key, out);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return out;
}

/** Headers for every private family media response. */
export function privateMediaHeaders(contentType: string, length: number): Headers {
  return new Headers({
    "Content-Type": contentType,
    "Content-Length": String(length),
    // Never stored by a browser cache, a proxy or a CDN; never indexed.
    "Cache-Control": "private, no-store, max-age=0",
    "X-Robots-Tag": "noindex, nofollow, noimageindex, noarchive",
    "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    Vary: "Accept, Cookie",
  });
}
