// The «Familias Paradise» and «Staff Paradise» wordmark sets (DESIGN_GUIDE §2, Wordmark). The files are generated
// by scripts/brand/wordmark.py; this guards what a hand edit or a bad regeneration would
// break: outlines only, a title, the token colours, nothing the guide forbids, the official
// imagotype copied unchanged, the inline outlines matching the files, and the icon sizes.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { WORDMARK_HORIZONTAL } from "@/components/ui/wordmark-horizontal";
import { WORDMARK_STACKED } from "@/components/ui/wordmark-stacked";
import { WORDMARK_STAFF } from "@/components/ui/wordmark-staff";

const root = join(import.meta.dirname, "..", "..");
const pub = (...p: string[]) => join(root, "public", ...p);
/** `familias-apilado-crema.svg` → public/brand/familias/. */
const read = (f: string) => readFileSync(pub("brand", f.split("-")[0]!, f), "utf8");

const NIGHT = "#28282B";
const ON_NIGHT = "#F1ECE0";
const WHITE = "#FFFFFF";

describe.each([
  ["familias", "Familias Paradise"],
  ["staff", "Staff Paradise"],
])("wordmark files: %s", (slug, name) => {
  const files = readdirSync(pub("brand", slug)).filter((f) => f.endsWith(".svg"));

  it("has every form on both surfaces", () => {
    const forms = ["apilado", "horizontal", "con-imagotipo", "icono"];
    const expected = forms.flatMap((f) => [`${slug}-${f}-crema.svg`, `${slug}-${f}-noche.svg`]);
    expect(files.sort()).toEqual(expected.sort());
  });

  it.each(files)("%s: outlines, a title, a viewBox, token ink, nothing forbidden", (f) => {
    const svg = read(f);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[\d -]+"/);
    expect(svg).toContain(`<title id="t">${name}`);
    expect(svg).not.toMatch(/<text|<image|font-family|filter|Gradient|opacity|stroke/i);
    // Ink for the surface: night on cream, cream on night (an icon also paints its ground).
    // The night lockup keeps the official white imagotype, and its words are white with it.
    const ink = f.includes("-crema") ? NIGHT : f.includes("con-imagotipo") ? WHITE : ON_NIGHT;
    expect(svg).toContain(`<g fill="${ink}">`);
    const colours = new Set(svg.match(/#[0-9A-Fa-f]{6}/g));
    expect([...colours].every((c) => [NIGHT, ON_NIGHT, WHITE].includes(c))).toBe(true);
    if (!f.includes("con-imagotipo-noche")) expect(colours.has(WHITE)).toBe(false);
  });

  it("copies the official imagotype unchanged into the lockup: paths and fill", () => {
    for (const [surface, file] of [
      ["crema", "paradise-imagotipo.svg"],
      ["noche", "paradise-imagotipo-blanco.svg"],
    ] as const) {
      const official = readFileSync(pub("brand", file), "utf8");
      const paths = [...official.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]!);
      const fills = new Set([...official.matchAll(/fill="(#[0-9A-F]{6})"/gi)].map((m) => m[1]!));
      expect(paths).toHaveLength(3);
      expect(fills.size).toBe(1);
      const lockup = read(`${slug}-con-imagotipo-${surface}.svg`);
      const mark = `<g fill="${[...fills][0]}">${paths.map((d) => `<path d="${d}"/>`).join("")}</g>`;
      expect(lockup).toContain(mark);
    }
  });
});

describe("inline wordmarks", () => {
  it("draws the same outlines inline as in the files", () => {
    for (const [art, file] of [
      [WORDMARK_STACKED, "familias-apilado-crema.svg"],
      [WORDMARK_HORIZONTAL, "familias-horizontal-crema.svg"],
      [WORDMARK_STAFF, "staff-apilado-crema.svg"],
    ] as const) {
      const svg = read(file);
      expect(svg).toContain(`viewBox="0 0 ${art.width} ${art.height}"`);
      for (const d of art.paths) expect(svg).toContain(`<path d="${d}"/>`);
    }
  });
});

describe.each([
  ["familias", ""],
  ["staff", "staff-"],
])("app icons: %s", (slug, prefix) => {
  /** Width and height from a PNG's IHDR chunk. */
  const size = (name: string) => {
    const png = readFileSync(pub(name));
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };

  it("renders the PNGs at the sizes the manifest and the layout declare", () => {
    expect(size(`${prefix}icon-192.png`)).toEqual([192, 192]);
    expect(size(`${prefix}icon-512.png`)).toEqual([512, 512]);
    expect(size(`${prefix}icon-maskable-512.png`)).toEqual([512, 512]);
    expect(size(`${prefix}apple-touch-icon.png`)).toEqual([180, 180]);
  });

  it("is the night wordmark icon, the maskable one full bleed", () => {
    expect(readFileSync(pub(`${prefix}icon.svg`), "utf8")).toBe(read(`${slug}-icono-noche.svg`));
    const maskable = readFileSync(pub(`${prefix}icon-maskable.svg`), "utf8");
    expect(maskable).toContain(`<rect width="512" height="512" fill="${NIGHT}"/>`);
    expect(maskable).toContain(`<g fill="${ON_NIGHT}">`);
  });
});
