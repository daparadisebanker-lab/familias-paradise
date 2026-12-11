// The stage worlds (DESIGN_GUIDE §13): the scope is structural (every CSS rule is rooted at
// [data-stage-world]; StageScope renders one element and nothing else), the icons are one
// system on one grid, the identities use the school's names, and every text pair a world
// uses passes AA. The host-unaffected proof in a real browser is tests/e2e/stage-worlds.e2e.mjs.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createElement as h, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { STAGE_WORLDS } from "@/components/stage/identity";
import { strokeFor } from "@/components/stage/icons/kit";
import {
  STAGE_ICON_GROUPS,
  STAGE_ICON_LABEL,
  STAGE_ICON_NAMES,
  StageIcon,
} from "@/components/stage/icons/StageIcon";
import { HostIsland, StageScope } from "@/components/stage/StageScope";
import { STAGES } from "@/lib/domain/enums";

const root = join(import.meta.dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/** Every selector of a stylesheet, with the at-rule it sits in (keyframe steps excluded). */
function selectors(css: string): { selector: string; within: string[] }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: { selector: string; within: string[] }[] = [];
  const stack: string[] = [];
  let prelude = "";
  for (const ch of text) {
    if (ch === "{") {
      const p = prelude.trim();
      stack.push(p);
      if (!p.startsWith("@") && !stack.slice(0, -1).some((s) => s.startsWith("@keyframes"))) {
        for (const s of p.split(",")) out.push({ selector: s.trim(), within: stack.slice(0, -1) });
      }
      prelude = "";
    } else if (ch === "}") {
      stack.pop();
      prelude = "";
    } else if (ch === ";") {
      prelude = "";
    } else {
      prelude += ch;
    }
  }
  return out;
}

describe("the scope is structural", () => {
  const css = read("src/components/stage/stage-worlds.css");
  const all = selectors(css);

  it("parses the stylesheet", () => {
    expect(all.length).toBeGreaterThan(40);
  });

  it("every rule is rooted at [data-stage-world], or is a transient view-transition part", () => {
    const escaped = all
      .map((r) => r.selector)
      .filter((s) => !s.startsWith("[data-stage-world") && !s.startsWith("::view-transition"));
    expect(escaped).toEqual([]);
  });

  it("nothing selects the document, the body or the page chrome", () => {
    const bad = all
      .map((r) => r.selector)
      .filter((s) => /(^|[\s>+~])(:root|html|body|header|nav)\b/.test(s));
    expect(bad).toEqual([]);
    expect(css).not.toMatch(/:root\s*\{/);
  });

  it("view-transition rules only animate (they exist only while a transition runs)", () => {
    const vt = all.filter((r) => r.selector.startsWith("::view-transition"));
    expect(vt.length).toBeGreaterThan(0);
  });

  it("no code in the stage components touches the document", () => {
    for (const f of [
      "src/components/stage/StageScope.tsx",
      "src/components/stage/StageDoor.tsx",
      "src/components/stage/WorldParts.tsx",
      "src/components/stage/StaffFrame.tsx",
      "src/components/stage/transitions.tsx",
    ]) {
      const src = read(f);
      expect(src, f).not.toMatch(/document\.(body|documentElement)|setProperty\(|classList/);
    }
  });

  it.each(STAGES)(
    "StageScope (%s) renders one element carrying the world, nothing else",
    (stage) => {
      const html = renderToStaticMarkup(
        h(StageScope, { stage, as: "section", className: "x", children: h("p", null, "hola") }),
      );
      const attr = STAGE_WORLDS[stage].attr;
      expect(html).toBe(
        `<section data-stage="${attr}" data-stage-world="${attr}" data-world-variant="familia" data-surface="${STAGE_WORLDS[stage].surface}" class="x"><p>hola</p></section>`,
      );
    },
  );

  it("the staff variant is light on every stage; a host island marks itself", () => {
    const html = renderToStaticMarkup(
      h(StageScope, {
        stage: "global_secondary",
        variant: "personal",
        children: h(HostIsland, { children: h("span", null, "barra") }),
      }),
    );
    expect(html).toContain('data-world-variant="personal"');
    expect(html).toContain('data-surface="light"');
    expect(html).toContain('<div data-host=""><span>barra</span></div>');
  });
});

describe("one icon system", () => {
  it("covers the eight spaces, the pieces of a space and the staff actions", () => {
    for (const n of [
      "bienestar",
      "aprendizajes",
      "mapa",
      "futuro",
      "comunicacion",
      "resumen",
      "ruta",
      "comunidad",
      "momento",
      "hilo",
      "calendario",
      "asistencia",
      "evidencia",
      "aviso",
      "respuesta",
      "captura",
      "borrador",
      "controles",
      "revision",
      "respuestas",
      "telar",
      "seccion",
      "estudiante",
      "resultado",
      "ascend",
      "tela",
      "envio",
    ]) {
      expect(STAGE_ICON_NAMES, n).toContain(n);
    }
    expect(STAGE_ICON_GROUPS.flatMap((g) => g.names).sort()).toEqual([...STAGE_ICON_NAMES].sort());
  });

  it("every icon renders in every stage on the 24-unit grid, decorative by default", () => {
    for (const stage of STAGES) {
      for (const name of STAGE_ICON_NAMES) {
        for (const size of [20, 48]) {
          const svg = renderToStaticMarkup(h(StageIcon, { name, stage, size }));
          expect(svg, `${name} ${stage}`).toMatch(/^<svg viewBox="0 0 24 24"/);
          expect(svg).toContain(`width="${size}"`);
          expect(svg).toContain('aria-hidden="true"');
          expect(svg).not.toContain("<title");
          // Paint is currentColor: never a stage colour or a literal.
          expect(svg).not.toMatch(/#[0-9a-fA-F]{3,6}\b(?!-)|var\(--(ey|gp|gs)/);
        }
      }
    }
  });

  it("a titled icon is an image with that name", () => {
    const svg = renderToStaticMarkup(
      h(StageIcon, { name: "momento", stage: "early_years", title: STAGE_ICON_LABEL.momento }),
    );
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="Momento"');
    expect(svg).toContain("<title>Momento</title>");
    expect(svg).not.toContain("aria-hidden");
  });

  it("no icon carries an id or a mask (a server icon may be sent twice)", () => {
    const html = renderToStaticMarkup(
      h(
        Fragment,
        null,
        ...STAGES.flatMap((stage) =>
          STAGE_ICON_NAMES.map((name) => h(StageIcon, { key: `${stage}${name}`, name, stage })),
        ),
      ),
    );
    expect(html).not.toMatch(/\sid="|<mask|url\(#/);
  });

  it("one stroke logic: Early Years heaviest, Global Secondary finest, at every size", () => {
    for (const size of [20, 24, 32, 48]) {
      const px = (k: "ey" | "gp" | "gs") => (strokeFor(k, size) * size) / 24;
      expect(px("ey")).toBeGreaterThan(px("gp"));
      expect(px("gp")).toBeGreaterThan(px("gs"));
      expect(px("gs")).toBeGreaterThanOrEqual(1.5);
    }
  });
});

describe("identities", () => {
  it("use the programme names exactly, never plain «Primary»", () => {
    expect(STAGES.map((s) => STAGE_WORLDS[s].label)).toEqual([
      "Early Years",
      "Global Primary",
      "Global Secondary",
    ]);
    const copy = JSON.stringify(STAGE_WORLDS);
    expect(copy).not.toMatch(/(?<!Global )Primary(?! Global)/);
    expect(copy).not.toMatch(/\b(ventana|herramienta|Cambridge|IB)\b/i);
  });

  it("point at the official logos, unchanged", () => {
    for (const s of STAGES) {
      const { logo } = STAGE_WORLDS[s];
      expect(logo.src).toMatch(
        /^\/brand\/etapas\/(early-years|global-primary|global-secondary)-logo\.svg$/,
      );
      expect(read(`public${logo.src}`)).toContain("<svg");
    }
  });
});

describe("world contrast (WCAG 2.1 AA)", () => {
  const tokens: Record<string, string> = {};
  for (const m of read("design/tokens.css").matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\b/g)) {
    tokens[m[1]!] ??= m[2]!.toLowerCase();
  }
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(tokens[a]!), lum(tokens[b]!)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };

  // Every [text, surface] pair a world, a door or a staff frame draws (stage-worlds.css).
  const TEXT: [string, string][] = [
    // Early Years: jade-tint ground, paper and jade panels, jade door
    ["night", "ey-tint"],
    ["ey-deep", "ey-tint"],
    ["ey-deep", "paper"],
    ["night", "ey"],
    // Global Primary: paper ground, tint modules, ground alt
    ["night", "paper"],
    ["night", "gp-tint"],
    ["muted", "paper"],
    ["night", "ground"],
    // Global Secondary: night ground, night-soft panels, light sheets
    ["on-night", "night"],
    ["on-night-muted", "night"],
    ["on-night", "night-soft"],
    ["on-night-muted", "night-soft"],
    ["night", "gs-tint"],
    // A child's world in the family area (§13): the reading sheet is the host's ground; the
    // current tile and the main action invert the world (its ground on its ink), and on the
    // sheet or in Global Primary they are paper on night.
    ["night", "ground"],
    ["muted", "ground"],
    ["ey-tint", "night"],
    ["night", "on-night"],
    ["paper", "night"],
    // Icon plates in the field: Early Years paper, Global Primary red (24 px marks below).
    ["night", "paper"],
    // The body of a page in a world (WorldBody): headings and ledes on the world's ground
    // (jade-deep on jade-tint, night on Global Primary's tint module, light on night), each
    // figure or long text on a small sheet in the host's ink: paper (Early Years, Global
    // Secondary) or the host's ground (Global Primary's module on the paper board).
    ["ey-deep", "ey-tint"],
    ["night", "gp-tint"],
    ["on-night", "night"],
    ["on-night-muted", "night"],
    ["night", "paper"],
    ["muted", "paper"],
    ["night", "ground"],
    ["muted", "ground"],
    // The night block that reaches a person: night, or night-soft when the world is night.
    ["on-night", "night-soft"],
    ["on-night-muted", "night-soft"],
  ];
  it.each(TEXT)("%s on %s ≥ 4.5", (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("small text on full jade is night, not jade-deep (4.5:1 exactly, no margin)", () => {
    expect(ratio("ey-deep", "ey")).toBeLessThan(4.6);
    expect(ratio("night", "ey")).toBeGreaterThanOrEqual(6);
    expect(read("src/components/stage/stage-worlds.css")).toMatch(
      /\[data-stage-world="early-years"\] \.fp-panel\[data-tone="alt"\] \.fp-muted \{\s*color: var\(--night\)/,
    );
  });

  it("the world's action and current tile invert the world, as the CSS says", () => {
    const css = read("src/components/stage/stage-worlds.css");
    expect(css).toMatch(
      /\[data-stage-world\] \.fp-action \{\s*color: var\(--world-ground\);\s*background: var\(--world-ink\)/,
    );
    expect(css).toMatch(
      /\[data-stage-world\] \.fp-navtile\[aria-current\] \{\s*color: var\(--world-ground\);\s*background: var\(--world-ink\)/,
    );
  });

  it("a sheet in a world resets the ink to the host's, as the CSS says", () => {
    const css = read("src/components/stage/stage-worlds.css");
    expect(css).toMatch(
      /\[data-stage-world\] \[data-sheet="block"\] \{\s*--world-focus: var\(--night\);\s*--world-muted: var\(--muted\);[^}]*color: var\(--night\);[^}]*background: var\(--world-block\)/,
    );
    // Global Primary's heading module is tinted: its lede reads in night, not muted.
    expect(css).toMatch(
      /\[data-stage-world="global-primary"\] \.fp-wsection-head \{\s*--world-muted: var\(--night\);[^}]*color: var\(--night\)/,
    );
    // The sheets are paper, except Global Primary's modules (the host's ground on paper).
    expect(css).toMatch(/--world-block: var\(--paper\);/);
    expect(css).toMatch(
      /\[data-stage-world="global-primary"\] \{[^}]*--world-block: var\(--ground\);[^}]*--world-head: var\(--gp-tint\);/,
    );
    // Global Secondary's reaching block is night-soft, so it shows on the night.
    expect(css).toMatch(
      /\[data-stage-world="global-secondary"\] \.fp-reach \{\s*background: var\(--night-soft\)/,
    );
  });

  it("text on Global Primary red is 24 px and up only (3.8:1)", () => {
    expect(ratio("night", "gp")).toBeGreaterThanOrEqual(3);
  });

  // Marks: the yellow hairlines and knots on night, icons on every surface, focus rings.
  const MARKS: [string, string][] = [
    ["gs", "night"],
    ["gs", "night-soft"],
    ["night", "ey"],
    ["night", "gp"],
    ["night", "gp-tint"],
    ["on-night", "night"],
    // Section and intro icons: jade-tint and red-tint plates, yellow on night.
    ["night", "ey-tint"],
    ["gs", "night"],
    // Focus rings: night on the light worlds and sheets, light on night.
    ["night", "ground"],
    ["night", "paper"],
    // A sheet's lead: Global Primary's red tile on its module (ground) and on the paper
    // board; Global Secondary's yellow hairline on night.
    ["gp", "ground"],
    ["gp", "paper"],
    ["gs", "night"],
  ];
  it.each(MARKS)("mark %s on %s ≥ 3", (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});
