// The teacher portal's frames (DESIGN_GUIDE «Portal docente»): the work panels are scoped to
// the staff frame (every rule rooted at [data-stage-world][data-world-variant="personal"]),
// every text pair they draw passes AA, the frame is one scope and nothing else, and the
// navigation keeps every route one tap or two away. The real-browser proof that the host
// chrome is untouched is tests/e2e/stage-worlds.e2e.mjs.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SectionFrame } from "@/components/docente/SectionFrame";
import { STAGE_ICON_NAMES, StageIcon } from "@/components/stage/icons/StageIcon";
import { PHONE_BAR_ITEMS, hasPhoneBar, staffNav } from "@/components/shell/staff-nav";
import { STAGES } from "@/lib/domain/enums";

const root = join(import.meta.dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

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

describe("the portal's panels are scoped to the staff frame", () => {
  const css = read("src/components/docente/docente-worlds.css");
  const all = selectors(css);

  it("parses the stylesheet", () => {
    expect(all.length).toBeGreaterThan(20);
  });

  it("every rule is rooted at a personal world", () => {
    for (const { selector } of all) {
      expect(selector, selector).toMatch(
        /^\[data-stage-world(="[a-z-]+")?\]\[data-world-variant="personal"\]/,
      );
    }
  });

  it("never selects the document or the host chrome", () => {
    expect(css).not.toMatch(/(^|[\s,}])(:root|html|body)\b/);
    expect(css).not.toMatch(/data-staff-shell|data-staff-nav|data-host-bar/);
  });

  it("entry motion runs only without a reduced-motion preference", () => {
    const animated = all.filter((s) => /animation/.test(css) && s.within.length > 0);
    expect(animated.length).toBeGreaterThan(0);
    for (const m of css.matchAll(/animation(-name)?:/g)) {
      const before = css.slice(0, m.index);
      const open = before.lastIndexOf("@media");
      expect(before.slice(open, open + 60)).toMatch(/prefers-reduced-motion: no-preference/);
    }
  });

  it("capture has no page-wide skin any more", () => {
    expect(existsSync(join(root, "src/app/docente/captura/theme.ts"))).toBe(false);
    const page = read("src/app/docente/captura/page.tsx");
    expect(page).not.toMatch(/html:has|<style/);
    expect(page).toMatch(/data-capture-room/);
    expect(page).toMatch(/Salir de la captura/);
  });
});

describe("staff frame contrast (WCAG 2.1 AA)", () => {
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
    expect(tokens[a], a).toBeDefined();
    expect(tokens[b], b).toBeDefined();
    const [hi, lo] = [lum(tokens[a]!), lum(tokens[b]!)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };

  // [text, surface, where]: the three frames' header fields, the panels, the lead panels,
  // the capture room and the family preview's sheets.
  const TEXT: [string, string, string][] = [
    ["night", "ey-tint", "Early Years frame field"],
    ["night", "gp-tint", "Global Primary frame field and lead panel"],
    ["on-night", "night", "Global Secondary frame field, lead panel, capture room"],
    ["on-night-muted", "night", "Global Secondary lead panel's quiet text, capture room"],
    ["night", "ey", "Early Years lead panel (small text stays night)"],
    ["night", "paper", "every other panel"],
    ["muted", "paper", "meeting lines and states on a panel"],
    ["muted", "ground", "page heads on the host ground, Global Primary preview sheet"],
    ["night", "gs", "Global Secondary preview name field"],
  ];
  it.each(TEXT)("%s on %s ≥ 4.5 (%s)", (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("muted ink is never put on a tint or full stage colour", () => {
    expect(ratio("muted", "ey-tint")).toBeLessThan(4.5);
    expect(ratio("muted", "gp-tint")).toBeLessThan(4.5);
    const css = read("src/components/docente/docente-worlds.css");
    expect(css).toMatch(/\.fp-job\[data-lead\] \.fp-job-muted[\s\S]*?\{\s*color: var\(--night\)/);
  });

  const MARKS: [string, string][] = [
    ["night", "gp"],
    ["night", "gp-tint"],
    ["night", "ey"],
    ["gs", "night"],
    ["on-night", "night"],
  ];
  it.each(MARKS)("icon or mark %s on %s ≥ 3", (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});

describe("the section frame is one scope", () => {
  it.each(STAGES)("%s: one personal world, the header, the foot band", (stage) => {
    const html = renderToStaticMarkup(
      h(SectionFrame, { stage, section: "4.º B", role: "teacher", children: h("p", null, "x") }),
    );
    expect(html.match(/data-stage-world=/g)).toHaveLength(1);
    expect(html).toMatch(/data-world-variant="personal"/);
    expect(html).toMatch(/Usted enseña aquí/);
    expect(html).not.toMatch(/<html|<body/);
  });
});

describe("the host icon inflection", () => {
  it.each(STAGE_ICON_NAMES)("%s draws in the host inflection with currentColor only", (name) => {
    const svg = renderToStaticMarkup(h(StageIcon, { name, stage: "host", size: 24 }));
    expect(svg).toMatch(/<svg/);
    expect(svg).not.toMatch(/#[0-9a-f]{3,6}\b/i);
    expect(svg).not.toMatch(/\sid=/);
  });

  it("the week has its own drawing", () => {
    expect(STAGE_ICON_NAMES).toContain("semana");
  });
});

describe("staff navigation: one hand on a phone, every route reachable", () => {
  const docente = staffNav("tutor");

  it("the teacher's area starts at the week", () => {
    expect(docente[0]!.href).toBe("/docente");
  });

  it("every item has an icon and a short label for the bottom bar", () => {
    for (const item of docente) {
      expect(item.icon, item.href).toBeDefined();
      expect((item.short ?? item.label).length, item.href).toBeLessThanOrEqual(12);
    }
  });

  it("the bar holds four jobs plus «Más»; the rest stay one tap away", () => {
    expect(PHONE_BAR_ITEMS).toBe(4);
    expect(hasPhoneBar(docente)).toBe(true);
    expect(docente.slice(0, PHONE_BAR_ITEMS).map((i) => i.href)).toEqual([
      "/docente",
      "/docente/asistencia",
      "/docente/captura",
      "/docente/revision",
    ]);
    const hrefs = docente.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of [
      "/docente/respuestas",
      "/docente/aprendizajes",
      "/docente/avisos",
      "/docente/panel",
      "/docente/estudiantes",
    ]) {
      expect(hrefs).toContain(href);
    }
  });

  it("leadership has four places, enough for the bottom bar; each team starts at its own home", () => {
    expect(hasPhoneBar(staffNav("leadership"))).toBe(true);
    const coord = staffNav("coordinator").map((i) => i.href);
    expect(coord[0]).toBe("/coordinacion");
    // Coordination still reaches every page of the teachers' and the school's areas.
    for (const { href } of [...docente, ...staffNav("leadership")]) expect(coord).toContain(href);
    expect(new Set(coord).size).toBe(coord.length);
    expect(staffNav("psychology")[0]!.href).toBe("/bienestar");
    for (const role of ["coordinator", "psychology"] as const)
      for (const i of staffNav(role))
        expect((i.short ?? i.label).length, i.href).toBeLessThanOrEqual(12);
  });

  it("nobody but psychology is offered Bienestar", () => {
    for (const role of ["teacher", "tutor", "coordinator", "leadership"] as const)
      expect(staffNav(role).map((i) => i.href)).not.toContain("/bienestar");
  });
});
