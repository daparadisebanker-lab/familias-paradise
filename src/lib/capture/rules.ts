/**
 * Capture rules shared by the device (client component) and the server. No secrets and no
 * server imports here: the client bundle includes this file.
 */

export const AUDIO_MIMES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/aac",
  "audio/wav",
] as const;
export type AudioMime = (typeof AUDIO_MIMES)[number];

export const AUDIO_LIMITS = {
  /** Hard stop on the device (spec §5: up to 30 s). */
  maxSeconds: 30,
  /** Recorder timeslices can overshoot the stop by a fraction of a second. */
  toleranceSeconds: 0.5,
  minSeconds: 0.5,
  /** 30 s of voice is ~100–500 KB; anything near this is not a voice note. */
  maxBytes: 2_000_000,
  /** 320 kbit/s, above any phone's voice-note bitrate. */
  maxBytesPerSecond: 40_000,
} as const;

export const IMAGE_LIMITS = {
  /** The device downsizes before queueing; this only stops abuse. */
  maxBytes: 12_000_000,
  maxEdge: 1600,
  maxInputPixels: 50_000_000,
  formats: ["jpeg", "png", "webp", "heif"] as readonly string[],
} as const;

/** Upload body ceiling: two audio files and two images, plus form overhead. */
export const MAX_UPLOAD_BYTES = 2 * AUDIO_LIMITS.maxBytes + 2 * IMAGE_LIMITS.maxBytes + 64_000;

/** Recorder types in order of preference; the first the device supports wins. */
export const RECORDER_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/aac",
] as const;

/** Client-generated idempotency key: a v4 UUID (lowercase, fits the media key rules). */
export const CLIENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** How far a device clock may disagree with ours, and how old a queued capture may be. */
export const RECORDED_AT_SKEW_MS = 5 * 60_000;
export const RECORDED_AT_MAX_AGE_MS = 8 * 24 * 60 * 60_000;

/** Demo dictation: the typed text stands in for a transcript. */
export const DICTATION_LIMITS = { min: 10, max: 600 } as const;

/** Free space below which the device warns before recording (E2-09). */
export const LOW_STORAGE_BYTES = 8_000_000;
