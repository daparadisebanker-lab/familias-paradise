import { describe, expect, it } from "vitest";

import {
  compareTranscribers,
  createProviderTranscriber,
  nameRecall,
  wordErrorRate,
  type SpeechToTextProvider,
} from "@/lib/drafting/transcribe/provider";
import { createMemoryMediaStore } from "@/lib/ports/media";

describe("speech-to-text seam (E3-01)", () => {
  it("word error rate ignores accents and punctuation", () => {
    expect(wordErrorRate("El lunes explicó con fichas.", "el lunes explico con fichas")).toBe(0);
    expect(wordErrorRate("uno dos tres cuatro", "uno tres cuatro")).toBe(0.25);
    expect(wordErrorRate("", "")).toBe(0);
  });

  it("name recall counts names heard", () => {
    expect(nameRecall(["Valentina", "Nicolás"], "Valentina ayudó a nicolas")).toBe(1);
    expect(nameRecall(["Valentina", "Nicolás"], "Valentina ayudó a un compañero")).toBe(0.5);
  });

  it("wraps a provider as the Transcriber port, with a timeout", async () => {
    const media = createMemoryMediaStore();
    await media.put("a.webm", new Uint8Array([1, 2, 3]), "audio/webm");
    const fast: SpeechToTextProvider = {
      name: "fast",
      async recognize({ audio }) {
        return { text: ` ${audio.length} bytes `, confidence: 0.9 };
      },
    };
    const t = createProviderTranscriber(fast, media);
    const r = await t.transcribe({
      audioPath: "a.webm",
      mimeType: "audio/webm",
      language: "es-PE",
    });
    expect(r).toMatchObject({ text: "3 bytes", provider: "fast", confidence: 0.9 });

    const slow: SpeechToTextProvider = {
      name: "slow",
      recognize: ({ signal }) =>
        new Promise((_, reject) =>
          signal.addEventListener("abort", () => reject(new Error("aborted"))),
        ),
    };
    await expect(
      createProviderTranscriber(slow, media, { timeoutMs: 20 }).transcribe({
        audioPath: "a.webm",
        mimeType: "audio/webm",
        language: "es-PE",
      }),
    ).rejects.toThrow(/^transcriber_timeout/);
    await expect(
      t.transcribe({ audioPath: "missing.webm", mimeType: "audio/webm", language: "es-PE" }),
    ).rejects.toThrow(/^audio_not_found/);
  });

  it("compares two providers on the same samples", async () => {
    const media = createMemoryMediaStore();
    await media.put("s1.webm", new Uint8Array([1]), "audio/webm");
    const exact: SpeechToTextProvider = {
      name: "exact",
      recognize: async () => ({ text: "Valentina midió la sombra del poste", confidence: null }),
    };
    const sloppy: SpeechToTextProvider = {
      name: "sloppy",
      recognize: async () => ({ text: "valentin a midio la sombra", confidence: null }),
    };
    const scores = await compareTranscribers(
      [createProviderTranscriber(exact, media), createProviderTranscriber(sloppy, media)],
      [
        {
          id: "1",
          audioPath: "s1.webm",
          mimeType: "audio/webm",
          reference: "Valentina midió la sombra del poste.",
          names: ["Valentina"],
        },
      ],
    );
    expect(scores[0]).toMatchObject({ provider: "exact", meanWer: 0, nameRecall: 1, failures: 0 });
    expect(scores[1]!.meanWer).toBeGreaterThan(0);
    expect(scores[1]!.nameRecall).toBe(0);
  });
});
