import "server-only";

import sharp from "sharp";

import { CaptureError } from "./errors";
import { AUDIO_LIMITS, IMAGE_LIMITS, type AudioMime } from "./rules";

/**
 * Server-side validation of what a device uploads (E2-07). The browser's declared type is
 * never trusted on its own: the container is sniffed from the first bytes, the size must be
 * plausible for the declared duration, and images are re-encoded so that nothing the camera
 * wrote (EXIF, GPS, maker notes, thumbnails) survives.
 */

/** Container families we accept, by magic bytes. */
function sniffAudio(bytes: Uint8Array): AudioMime | null {
  const b = bytes;
  if (b.length < 12) return null;
  // Matroska / WebM: EBML header 1A 45 DF A3.
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "audio/webm";
  // Ogg: "OggS".
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return "audio/ogg";
  // ISO BMFF (MP4 / M4A): "ftyp" at offset 4.
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "audio/mp4";
  // ADTS AAC: sync word 0xFFF.
  if (b[0] === 0xff && (b[1]! & 0xf6) === 0xf0) return "audio/aac";
  // RIFF....WAVE (demo dictation stand-in).
  if (
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x41 &&
    b[10] === 0x56 &&
    b[11] === 0x45
  )
    return "audio/wav";
  return null;
}

/** Strip parameters ("audio/webm;codecs=opus" → "audio/webm") and map aliases. */
export function baseMime(declared: string): string {
  const base = declared.split(";")[0]!.trim().toLowerCase();
  if (base === "audio/x-m4a" || base === "audio/m4a") return "audio/mp4";
  if (base === "video/webm") return "audio/webm"; // some Android builds label audio-only webm so
  if (base === "audio/x-wav" || base === "audio/wave") return "audio/wav";
  return base;
}

export interface ValidAudio {
  bytes: Uint8Array;
  mime: AudioMime;
  seconds: number;
  extension: string;
}

const EXTENSION: Record<AudioMime, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
};

/**
 * Accept an audio upload only if the bytes are a container we know, the declared type agrees
 * with them, the duration is within 30 s and the size is plausible for that duration.
 */
export function validateAudio(
  bytes: Uint8Array,
  declaredMime: string,
  seconds: number,
  options: { allowWav?: boolean } = {},
): ValidAudio {
  if (bytes.byteLength === 0) throw new CaptureError("audio_empty");
  if (bytes.byteLength > AUDIO_LIMITS.maxBytes) throw new CaptureError("audio_too_large");
  if (!Number.isFinite(seconds) || seconds < AUDIO_LIMITS.minSeconds) {
    throw new CaptureError("audio_too_short");
  }
  if (seconds > AUDIO_LIMITS.maxSeconds + AUDIO_LIMITS.toleranceSeconds) {
    throw new CaptureError("audio_too_long");
  }
  const sniffed = sniffAudio(bytes);
  if (!sniffed) throw new CaptureError("audio_type_invalid");
  if (sniffed === "audio/wav" && !options.allowWav) throw new CaptureError("audio_type_invalid");
  const declared = baseMime(declaredMime);
  // The browser may label mp4 audio as "audio/aac" or the reverse; both are AAC in practice.
  const compatible =
    declared === sniffed ||
    (sniffed === "audio/mp4" && declared === "audio/aac") ||
    (sniffed === "audio/webm" && declared === "audio/ogg");
  if (!compatible) throw new CaptureError("audio_type_mismatch");
  // A 30 s voice note at the highest bitrate a phone uses is far below this; a file much
  // larger than duration × max bitrate is not what the recorder produced.
  const ceiling =
    sniffed === "audio/wav"
      ? AUDIO_LIMITS.maxBytes
      : Math.max(64_000, Math.ceil(seconds + 1) * AUDIO_LIMITS.maxBytesPerSecond);
  if (bytes.byteLength > ceiling) throw new CaptureError("audio_duration_mismatch");
  return { bytes, mime: sniffed, seconds: Math.min(seconds, 30), extension: EXTENSION[sniffed] };
}

export interface CleanImage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * Decode, orient, downscale and re-encode an image as WebP with no metadata at all. sharp
 * drops EXIF/XMP/IPTC/ICC unless asked to keep them; `.rotate()` applies the camera's
 * orientation first so the picture is upright once the tag is gone.
 */
export async function cleanImage(bytes: Uint8Array): Promise<CleanImage> {
  if (bytes.byteLength === 0) throw new CaptureError("image_empty");
  if (bytes.byteLength > IMAGE_LIMITS.maxBytes) throw new CaptureError("image_too_large");
  let format: string | undefined;
  try {
    format = (await sharp(bytes, { limitInputPixels: IMAGE_LIMITS.maxInputPixels }).metadata())
      .format;
  } catch {
    throw new CaptureError("image_type_invalid");
  }
  if (!format || !IMAGE_LIMITS.formats.includes(format)) {
    throw new CaptureError("image_type_invalid");
  }
  try {
    const { data, info } = await sharp(bytes, { limitInputPixels: IMAGE_LIMITS.maxInputPixels })
      .rotate()
      .resize({
        width: IMAGE_LIMITS.maxEdge,
        height: IMAGE_LIMITS.maxEdge,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return { bytes: new Uint8Array(data), width: info.width, height: info.height };
  } catch {
    throw new CaptureError("image_type_invalid");
  }
}

/**
 * Quiet 8 kHz mono PCM WAV. Demo dictation stores one of these as the capture's audio so
 * the rest of the pipeline (Transcriber port, playback) runs exactly as for a recording.
 */
export function silentWav(seconds: number): Uint8Array {
  const rate = 8000;
  const samples = Math.max(1, Math.round(rate * seconds));
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples * 2, 40);
  return new Uint8Array(buf);
}
