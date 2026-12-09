/**
 * pnpm eval [--json]
 *
 * Runs the drafting evaluation set (E3-07) on the configured drafter: the fixture by
 * default; DRAFTER=claude with ANTHROPIC_API_KEY runs it against the real adapter (costs
 * money: about 60 × 3 calls). Exits non-zero when a threshold is missed.
 */
import { createClaudeDrafter } from "@/lib/drafting/adapters/claude";
import { createFixtureDrafter } from "@/lib/drafting/adapters/fixture";
import { formatReport, runEval } from "@/lib/drafting/eval/run";
import { env } from "@/lib/env";

async function main() {
  const e = env();
  const drafter =
    e.DRAFTER === "claude"
      ? createClaudeDrafter({
          apiKey: e.ANTHROPIC_API_KEY,
          model: e.DRAFTER_MODEL,
          effort: e.DRAFTER_EFFORT,
          timeoutMs: e.DRAFTER_TIMEOUT_MS,
        })
      : createFixtureDrafter();
  const report = await runEval(drafter);
  if (process.argv.includes("--json")) {
    console.log(
      JSON.stringify(
        {
          ...report,
          results: report.results.map(({ id, outcome, flags }) => ({ id, outcome, flags })),
        },
        null,
        2,
      ),
    );
  } else {
    console.log(formatReport(report, { verbose: process.argv.includes("--verbose") }));
  }
  if (!report.passed) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
