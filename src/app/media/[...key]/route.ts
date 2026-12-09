import { assertKey, verifyMediaSignature } from "@/lib/ports/media";
import { getMediaStore } from "@/lib/ports";

/**
 * Private media (E2-07). Served only with a valid, unexpired signature minted by
 * MediaStore.signedUrl() after the caller passed row-level security for the window.
 * Never cached by shared caches.
 */
export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  const url = new URL(request.url);
  const exp = Number(url.searchParams.get("exp"));
  const sig = url.searchParams.get("sig") ?? "";
  try {
    assertKey(key);
  } catch {
    return new Response("Not Found", { status: 404 });
  }
  if (!verifyMediaSignature(key, exp, sig, new Date()))
    return new Response("Not Found", { status: 404 });
  const object = await getMediaStore().get(key);
  if (!object) return new Response("Not Found", { status: 404 });
  return new Response(new Uint8Array(object.bytes), {
    headers: {
      "Content-Type": object.contentType,
      "Content-Length": String(object.bytes.byteLength),
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
