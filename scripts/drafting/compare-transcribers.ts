/**
 * pnpm drafting:compare-transcribers <samples.json>
 *
 * E3-01 harness: scores speech-to-text providers on the same classroom audio (word error
 * rate, name recall, latency). The vendor is decision D-09 and is not chosen here: the
 * script runs the fixture transcriber against itself until two provider adapters exist
 * (register them in PROVIDERS below, each behind its own env key).
 *
 * samples.json: [{ "id", "audioPath", "mimeType", "reference", "names": [] }], with audio
 * paths in the local MediaStore (MEDIA_DIR). Real classroom audio needs the legal review
 * in BACKLOG L-01..L-05 first; until then use recordings of fictional transcripts.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

import { compareTranscribers, type ComparisonSample } from "@/lib/drafting/transcribe/provider";
import { env } from "@/lib/env";
import { createLocalMediaStore } from "@/lib/ports/media";
import { createFixtureTranscriber, type Transcriber } from "@/lib/ports/transcriber";

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: pnpm drafting:compare-transcribers <samples.json>");
    process.exit(2);
  }
  const samples = JSON.parse(await readFile(path.resolve(file), "utf8")) as ComparisonSample[];
  const media = createLocalMediaStore(env().MEDIA_DIR);
  // Provider adapters go here once D-09 is decided, e.g.
  //   createProviderTranscriber(createVendorA({ apiKey }), media)
  const PROVIDERS: Transcriber[] = [createFixtureTranscriber(media)];
  const scores = await compareTranscribers(PROVIDERS, samples);
  console.table(
    scores.map((s) => ({
      provider: s.provider,
      samples: s.samples,
      failures: s.failures,
      "WER (lower is better)": s.meanWer.toFixed(3),
      "name recall": s.nameRecall.toFixed(3),
      "p50 ms": s.p50Ms,
      "p95 ms": s.p95Ms,
    })),
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
