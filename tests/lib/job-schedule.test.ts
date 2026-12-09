import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { JOBS } = await import("@/lib/jobs");

const root = join(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const crons = (JSON.parse(read("vercel.json")) as { crons: { path: string; schedule: string }[] })
  .crons;

describe("cron schedule", () => {
  it("schedules every registered job exactly once, and nothing else", () => {
    const scheduled = crons.map((c) => c.path.replace(/^\/api\/cron\//, ""));
    expect([...scheduled].sort()).toEqual(Object.keys(JOBS).sort());
    expect(new Set(scheduled).size).toBe(scheduled.length);
  });

  it("documents each schedule next to the job and in DELIVERY.md §6", () => {
    const source = read("src/lib/jobs/index.ts");
    const delivery = read("docs/DELIVERY.md");
    for (const { path, schedule } of crons) {
      expect(source, path).toContain(`"${schedule}"`);
      expect(delivery, path).toMatch(
        new RegExp(`\`${path}\` \\| \`${schedule.replace(/\*/g, "\\*")}\``),
      );
    }
  });
});
