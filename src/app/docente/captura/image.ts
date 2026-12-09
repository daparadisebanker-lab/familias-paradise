"use client";

/**
 * Shrink a camera photo on the device before it is queued: a 12 MP photo becomes a
 * ~200–400 KB JPEG at 1600 px, which uploads on 4G in seconds and keeps IndexedDB small.
 * Re-encoding through a canvas also drops the camera's metadata; the server strips it again
 * with sharp whatever arrives (E2-07).
 */
export async function shrinkPhoto(file: Blob, maxEdge = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas_unavailable");
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) throw new Error("encode_failed");
    return blob;
  } finally {
    bitmap.close();
  }
}
