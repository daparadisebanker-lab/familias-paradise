// Colour contrast of the design tokens (WCAG 2.1 AA), checked from the token files
// themselves, plus two source rules that keep the measured pairs true in the screens:
// stage accents are never text, and no component hard-codes a colour.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/** `--name: #hex;` pairs from a CSS block. */
function hexTokens(css: string, prefix = "--"): Record<string, string> {
  const out: Record<string, string> = {};
  const re = new RegExp(`${prefix}([a-z-]+):\\s*(#[0-9a-fA-F]{6})\\b`, "g");
  for (const m of css.matchAll(re)) out[m[1]!] ??= m[2]!.toLowerCase();
  return out;
}

const tokens = hexTokens(read("design/tokens.css"));
const theme = hexTokens(read("src/app/globals.css"), "--color-");

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const c = (fg: string, bg: string) => {
  expect(tokens[fg], `token --${fg}`).toBeDefined();
  expect(tokens[bg], `token --${bg}`).toBeDefined();
  return contrast(tokens[fg]!, tokens[bg]!);
};

describe("design tokens", () => {
  it("the Tailwind theme carries exactly the token colours", () => {
    for (const [name, hex] of Object.entries(theme)) {
      expect(tokens[name], `--color-${name} has no token`).toBe(hex);
    }
  });
});

describe("text contrast, 4.5:1 (WCAG 1.4.3)", () => {
  // Every text/background pair the screens use. Add the pair here before using a new one.
  const TEXT: [fg: string, bg: string][] = [
    ["night", "ground"],
    ["night", "paper"],
    ["night", "alert-bg"],
    ["night", "ey"], // Early Years child's words block
    ["night", "gs"], // Global Secondary type-led hero
    ["night", "ey-tint"],
    ["night", "gp-tint"],
    ["night", "gs-tint"],
    ["muted", "ground"],
    ["muted", "paper"],
    ["muted", "alert-bg"],
    ["danger", "ground"],
    ["danger", "paper"],
    ["ey-deep", "ground"], // «Lista», approved notes
    ["ey-deep", "paper"],
    ["gp-deep", "ground"], // «Por revisar»
    ["gp-deep", "paper"],
    ["gs-deep", "ground"],
    ["alert-ink", "alert-bg"],
    ["on-night", "night"],
    ["on-night", "night-soft"],
    ["on-night-muted", "night"],
    ["on-night-muted", "night-soft"],
    ["ey-tint", "night"], // capture chips: already has a moment
    ["gs-tint", "night"], // capture notes
    // «Vivo» kit (DESIGN_GUIDE §15).
    ["night", "on-night"], // cream bubbles and the shown bar's pill in the night stat tiles
    // (initials on the Early Years lead card: night on ey, above; GS ring bubbles: on-night
    // on night-soft, above)
  ];
  it.each(TEXT)("%s on %s", (fg, bg) => {
    expect(c(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("body text never sits on Global Primary red (3.8:1): only 24 px and up", () => {
    expect(c("night", "gp")).toBeLessThan(4.5);
    expect(c("night", "gp")).toBeGreaterThanOrEqual(3);
  });

  it("muted text never sits on night (2.2:1): use on-night-muted there", () => {
    expect(c("muted", "night")).toBeLessThan(3);
  });
});

describe("non-text contrast, 3:1 (WCAG 1.4.11)", () => {
  const MARKS: [mark: string, bg: string][] = [
    ["night", "ground"], // focus ring, inputs' 1 px border, outlined chips
    ["night", "paper"],
    ["on-night", "night"], // focus ring and buttons on the capture screen
    ["on-night", "night-soft"],
    ["ey-deep", "ground"], // edge of the jade pass mark
    ["ey-deep", "paper"],
    ["gp-deep", "ground"], // 2 px fail outline
    ["gp-deep", "paper"],
    ["gs-deep", "ground"], // dashed edge of «borrador en preparación»
    ["gp", "night"], // record button and waveform on the capture screen
    ["ey", "night"],
    ["gs", "night"],
    // «Vivo» kit and the staff dock (DESIGN_GUIDE §14–§15).
    ["night", "on-night"], // the dock's centre circle: its night icon and its night ring
    ["night", "ey-tint"], // the ring's pendiente edge and icons in Early Years
    ["night", "gp-tint"],
  ];
  it.each(MARKS)("%s on %s", (fg, bg) => {
    expect(c(fg, bg)).toBeGreaterThanOrEqual(3);
  });

  it("stage fills alone are too light to mark a state on ground, so marks carry an edge", () => {
    for (const fill of ["ey", "gs", "ey-tint", "gs-tint", "gp-tint"]) {
      expect(c(fill, "ground"), fill).toBeLessThan(3);
    }
  });
});

function sources(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) return sources(path);
    return /\.(tsx?|css)$/.test(name) ? [path] : [];
  });
}

describe("source rules", () => {
  // /dev renders the fixture WhatsApp message in WhatsApp's own colours; it is demo-only.
  const files = [...sources("src/app"), ...sources("src/components")].filter(
    (f) => !relative("src/app/dev", f).match(/^[^.]/) && !f.endsWith("globals.css"),
  );

  it("a stage accent is never a text colour (DESIGN_GUIDE §2)", () => {
    const offenders = files.filter((f) =>
      /\btext-(ey|gp|gs|stage)(?![\w-])/.test(read(f)),
    );
    expect(offenders).toEqual([]);
  });

  it("no hard-coded colours in screens and components", () => {
    // The manifest and the viewport theme colour need a literal; they equal --ground.
    const allowed = new Set(["src/app/manifest.ts",
"src/app/staff.webmanifest/route.ts", "src/app/layout.tsx"]);
    const offenders = files
      .filter((f) => !allowed.has(f))
      .filter((f) => /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])|\brgba?\(/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});

describe("materials (DESIGN_GUIDE §2, Depth and material)", () => {
  // A sheen lays white over a surface: on night it brings the ground closer to the text.
  // Read the strongest white of each night material and check the text at that point.
  const css = read("design/tokens.css");
  const strongest = (token: string) => {
    const body = css.slice(css.indexOf(`--${token}:`)).split(";\n")[0]!;
    const whites = [...body.matchAll(/rgb\(255 255 255 \/ (\.?\d*\.?\d+)\)/g)];
    return Math.max(...whites.map((m) => Number(m[1])));
  };
  const lit = (hex: string, white: number) =>
    "#" +
    [1, 3, 5]
      .map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16);
        return Math.round(v + (255 - v) * white)
          .toString(16)
          .padStart(2, "0");
      })
      .join("");

  it.each(["material-night", "material-control", "light-soft"])("%s keeps night text", (m) => {
    const white = strongest(m);
    expect(white).toBeGreaterThan(0);
    // The pattern adds at most its own cream (6%) under the sheen.
    const ground = lit(tokens["night-soft"]!, white + (m === "material-night" ? 0.06 : 0));
    expect(contrast(tokens["on-night"]!, ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens["on-night-muted"]!, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it("the edge of a field is visible on ground and paper (1.4.11)", () => {
    expect(c("edge", "ground")).toBeGreaterThanOrEqual(3);
    expect(c("edge", "paper")).toBeGreaterThanOrEqual(3);
  });

  it("no monospace anywhere", () => {
    const offenders = sources("src").filter((f) => /font-mono|DM Mono/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});
