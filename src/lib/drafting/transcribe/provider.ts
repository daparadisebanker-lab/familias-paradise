import type { MediaStore } from "@/lib/ports/media";
import type { TranscribeInput, Transcriber } from "@/lib/ports/transcriber";

import { fold } from "../text";

/**
 * Speech-to-text seam (E3-01). The vendor is decision D-09 (open: data location and legal
 * review of cross-border transfer), so no provider is chosen here. A provider adapter
 * implements `SpeechToTextProvider` (bytes in, text out); `createProviderTranscriber`
 * turns it into the app's Transcriber port (reads the private audio from the MediaStore,
 * enforces the timeout, never logs content). The comparison harness
 * (scripts/drafting/compare-transcribers.ts) scores two providers on the same audio.
 */
export interface SpeechToTextProvider {
  readonly name: string;
  recognize(input: {
    audio: Uint8Array;
    mimeType: string;
    language: "es-PE";
    /** Words the provider may boost (roster first names, area names), if it supports it. */
    hints: string[];
    signal: AbortSignal;
  }): Promise<{ text: string; confidence: number | null }>;
}

export function createProviderTranscriber(
  provider: SpeechToTextProvider,
  media: MediaStore,
  options: { timeoutMs?: number; hints?: () => Promise<string[]> | string[] } = {},
): Transcriber {
  const timeoutMs = options.timeoutMs ?? 20_000;
  return {
    name: provider.name,
    async transcribe(input: TranscribeInput) {
      const started = Date.now();
      const stored = await media.get(input.audioPath);
      if (!stored) throw new Error("audio_not_found: capture audio is missing");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const r = await provider.recognize({
          audio: stored.bytes,
          mimeType: input.mimeType,
          language: input.language,
          hints: options.hints ? await options.hints() : [],
          signal: controller.signal,
        });
        return {
          text: r.text.trim(),
          confidence: r.confidence,
          provider: provider.name,
          ms: Date.now() - started,
        };
      } catch (error) {
        if (controller.signal.aborted)
          throw new Error("transcriber_timeout: provider did not answer in time");
        throw error;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

// ── Scoring for the comparison harness ──────────────────────────────────────────────────

const words = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/** Word error rate on folded words (accents and punctuation ignored). */
export function wordErrorRate(reference: string, hypothesis: string): number {
  const r = words(reference);
  const h = words(hypothesis);
  if (r.length === 0) return h.length === 0 ? 0 : 1;
  let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
  for (let i = 1; i <= r.length; i++) {
    const cur = [i];
    for (let j = 1; j <= h.length; j++) {
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (r[i - 1] === h[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[h.length]! / r.length;
}

/**
 * Share of the given names (as folded words) that appear in the hypothesis. Names matter
 * twice: the window must name the right child, and the other-student check needs them.
 */
export function nameRecall(names: string[], hypothesis: string): number {
  if (names.length === 0) return 1;
  const h = new Set(words(hypothesis));
  return names.filter((n) => words(n).every((w) => h.has(w))).length / names.length;
}

export interface ComparisonSample {
  id: string;
  audioPath: string;
  mimeType: string;
  reference: string;
  /** Names spoken in the audio (seed roster names only). */
  names: string[];
}

export interface ProviderScore {
  provider: string;
  samples: number;
  failures: number;
  meanWer: number;
  nameRecall: number;
  p50Ms: number;
  p95Ms: number;
}

const percentile = (xs: number[], p: number) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
};

/** Run every sample through every transcriber and score them side by side. */
export async function compareTranscribers(
  transcribers: Transcriber[],
  samples: ComparisonSample[],
): Promise<ProviderScore[]> {
  const out: ProviderScore[] = [];
  for (const t of transcribers) {
    const wers: number[] = [];
    const recalls: number[] = [];
    const ms: number[] = [];
    let failures = 0;
    for (const s of samples) {
      try {
        const r = await t.transcribe({
          audioPath: s.audioPath,
          mimeType: s.mimeType,
          language: "es-PE",
        });
        wers.push(wordErrorRate(s.reference, r.text));
        recalls.push(nameRecall(s.names, r.text));
        ms.push(r.ms);
      } catch {
        failures++;
        wers.push(1);
        recalls.push(0);
      }
    }
    const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    out.push({
      provider: t.name,
      samples: samples.length,
      failures,
      meanWer: mean(wers),
      nameRecall: mean(recalls),
      p50Ms: percentile(ms, 50),
      p95Ms: percentile(ms, 95),
    });
  }
  return out;
}
