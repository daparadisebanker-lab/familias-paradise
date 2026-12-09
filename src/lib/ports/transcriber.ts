import type { MediaStore } from "./media";

/** Transcriber port: speech → text, Spanish (Peru). Real providers are decision D-09. */
export interface TranscribeInput {
  audioPath: string;
  mimeType: string;
  language: "es-PE";
}

export interface TranscribeResult {
  text: string;
  /** 0–1 when the provider reports it. */
  confidence: number | null;
  provider: string;
  ms: number;
}

export interface Transcriber {
  readonly name: string;
  transcribe(input: TranscribeInput): Promise<TranscribeResult>;
}

/**
 * Fixture: returns the text stored next to the audio as `<path>.transcript.txt` (the seed
 * and the demo capture screen write it), or a fixed sentence. Deterministic and offline.
 */
export function createFixtureTranscriber(media: MediaStore): Transcriber {
  return {
    name: "fixture",
    async transcribe(input) {
      const started = Date.now();
      const sidecar = await media.get(`${input.audioPath}.transcript.txt`);
      const text = sidecar
        ? new TextDecoder().decode(sidecar.bytes).trim()
        : "El martes explicó a su grupo cómo midió la sombra del poste.";
      return { text, confidence: sidecar ? 1 : 0.5, provider: "fixture", ms: Date.now() - started };
    },
  };
}
