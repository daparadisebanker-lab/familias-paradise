import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import {
  CHECKLIST,
  DO_NOT_CLAIM,
  FALLBACK,
  MINUTES,
  RUN_OF_SHOW_TITLE,
} from "@/app/dev/en-vivo/guion/script";

const doc = readFileSync("docs/RUN_OF_SHOW.md", "utf8");

it("docs/RUN_OF_SHOW.md says what the printable page says", () => {
  expect(doc).toContain(RUN_OF_SHOW_TITLE);
  for (const m of MINUTES)
    for (const line of [m.time, m.title, m.click, m.docente, m.familia, m.direccion, m.docentes])
      expect(doc).toContain(line);
  for (const line of [...CHECKLIST, ...FALLBACK, ...DO_NOT_CLAIM]) expect(doc).toContain(line);
});

it("seven minutes, two framings, and only approved wording", () => {
  expect(MINUTES[0]!.time.startsWith("0:00")).toBe(true);
  expect(MINUTES.at(-1)!.time.endsWith("7:00")).toBe(true);
  const all = JSON.stringify({ MINUTES, CHECKLIST, FALLBACK, DO_NOT_CLAIM });
  expect(all).not.toMatch(/ventana|herramienta|!|colegio Cambridge|ranking de|\bPEI\b/i);
  // Figures: only the approved ones.
  const figures = (all.match(/\b\d{2,}\b/g) ?? []).filter(
    (n) => !["30", "330", "40", "15", "20", "28", "27", "13", "10", "00", "45", "15"].includes(n),
  );
  expect(figures).toEqual([]);
});
