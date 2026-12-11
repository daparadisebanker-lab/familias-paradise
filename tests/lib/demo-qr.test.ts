import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { encodeQr, qrSvgPath } from "@/lib/demo/qr";

/** Matrices made by the reference Python `qrcode` library (byte mode, ECC M), same mask. */
const FIXTURE = JSON.parse(readFileSync("tests/lib/fixtures/qr.json", "utf8")) as {
  text: string;
  version: number;
  mask: number;
  rows: string[];
}[];

it.each(FIXTURE.map((f) => [f.version, f]))("version %i matches the reference encoder", (_, f) => {
  const code = encodeQr(f.text, { mask: f.mask });
  expect(code.version).toBe(f.version);
  expect(code.modules.map((row) => row.map((m) => (m ? "1" : "0")).join(""))).toEqual(f.rows);
});

it("picks a version that fits and draws a path with a quiet zone", () => {
  const code = encodeQr("http://192.168.1.20:3292/dev/en-vivo/telefono");
  expect(code.version).toBeGreaterThanOrEqual(3);
  const { d, size } = qrSvgPath(code);
  expect(size).toBe(code.size + 8);
  expect(d).toMatch(/^M\d/);
  expect(() => encodeQr("x".repeat(400))).toThrow();
});
