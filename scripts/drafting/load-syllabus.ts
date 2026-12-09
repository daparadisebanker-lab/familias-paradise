/**
 * pnpm syllabus:load <file.json|file.csv> [--apply]
 *
 * Validates a syllabus file (docs/DRAFTING.md §3) and shows what would change. Nothing is
 * written without --apply (dry run by default). Local PGlite unless DATABASE_URL is set.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

import { runAsSystem } from "@/lib/db";
import { createPgliteDriver } from "@/lib/db/internal/pglite";
import { createPostgresDriver } from "@/lib/db/internal/postgres";
import { migrate } from "@/lib/db/internal/migrate";
import { parseSyllabus } from "@/lib/drafting/syllabus/format";
import { loadSyllabus } from "@/lib/drafting/syllabus/load";
import { env } from "@/lib/env";

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const apply = args.includes("--apply");
  if (!file) {
    console.error("Usage: pnpm syllabus:load <file.json|file.csv> [--apply]");
    process.exit(2);
  }
  const text = await readFile(path.resolve(file), "utf8");
  const parsed = parseSyllabus(text, file.toLowerCase().endsWith(".csv") ? "csv" : "json");
  if (!parsed.ok) {
    for (const i of parsed.issues) console.error(`✗ ${i.path || "(archivo)"}: ${i.message}`);
    process.exit(1);
  }

  const e = env();
  const driver = e.DATABASE_URL
    ? createPostgresDriver({ url: e.DATABASE_URL, max: 1 })
    : await createPgliteDriver({ dataDir: path.resolve(e.PGLITE_DATA_DIR) });
  if (!e.DATABASE_URL) await migrate(driver);
  try {
    const report = await runAsSystem(driver, "drafting.syllabus_load", (tx) =>
      loadSyllabus(tx, parsed.file, { dryRun: !apply }),
    );
    for (const p of report.plan) {
      console.log(
        `${p.action.padEnd(9)} ${p.section} · ${p.area} · B${p.bimester} U${p.unit} · ${p.title}`,
      );
    }
    for (const n of report.notInFile) {
      console.log(`kept      ${n.section} · ${n.area} · B${n.bimester} U${n.unit} (not in file)`);
    }
    for (const i of report.issues) console.error(`✗ ${i.path}: ${i.message}`);
    const { insert, update, unchanged } = report.counts;
    console.log(
      `${report.ok ? (apply ? "Applied" : "Dry run") : "Refused"}: ${insert} new, ${update} updated, ${unchanged} unchanged.` +
        (report.ok && !apply ? " Run again with --apply to write." : ""),
    );
    if (!report.ok) process.exitCode = 1;
  } finally {
    await driver.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
