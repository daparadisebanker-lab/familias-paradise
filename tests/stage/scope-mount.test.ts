// StageScope leaves no residue (DESIGN_GUIDE §13 «Contención»; scoped-experience law 2).
//
// A unit test in a real browser engine, with no app server: a host page made of the real
// tokens (design/tokens.css), the real stage stylesheet (stage-worlds.css) and host elements
// styled the way the app styles its chrome. Then, for every stage and every variant, the
// StageScope markup React renders is mounted beside the host and unmounted again. The host's
// computed styles (the document, the body, every host element, every :root token), its
// attributes and its scroll are read before, during and after: all three must be identical.
// The world itself must compute its own surface, so the stylesheet is proven to be live.
// The same walk through the real app, with pixels, is tests/e2e/stage-worlds.e2e.mjs.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { StageIcon } from "@/components/stage/icons/StageIcon";
import { HostIsland, StageScope, StageStep } from "@/components/stage/StageScope";
import type { WorldVariant } from "@/components/stage/identity";
import { STAGES, type Stage } from "@/lib/domain/enums";

// Playwright is pre-installed in the environment (as for the e2e suite), not a dependency.
// Its types are not installed either: this is the little of its API the test uses.
interface Page {
  setContent(html: string): Promise<void>;
  evaluate<R, A = undefined>(fn: (arg: A) => R | Promise<R>, arg?: A): Promise<R>;
  locator(selector: string): { count(): Promise<number> };
  close(): Promise<void>;
}
interface Browser {
  newPage(o: { viewport: { width: number; height: number } }): Promise<Page>;
  close(): Promise<void>;
}
const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as { chromium: { launch(): Promise<Browser> } };

const root = join(import.meta.dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/** The host: the app's own tokens and a stand-in for its chrome, as the app styles them. */
const HOST = `<!doctype html><html lang="es"><head><style>${read("design/tokens.css")}</style>
<style>${read("src/components/stage/stage-worlds.css")}</style>
<style>
  body { margin: 0; background: var(--ground); color: var(--night); font: 16px/1.5 var(--font-ui); }
  header.bar { display: flex; height: 56px; align-items: center; padding: 0 24px; }
  .eyebrow { font: 500 11px/1.4 var(--font-mono); letter-spacing: .1em; color: var(--muted); }
  h1 { font: 600 48px/1 var(--font-voice); margin: 0; }
  a { color: inherit; text-decoration: underline; }
  button { min-height: 48px; border: 1px solid var(--night); background: transparent; }
  .panel { background: var(--paper); padding: 24px; border-radius: var(--radius); }
</style></head><body>
<header class="bar" data-host-probe="bar"><a href="#" data-host-probe="wordmark">Familias Paradise</a><nav data-host-probe="nav">Cuenta</nav></header>
<main data-host-probe="main" style="min-height: 1600px"><p class="eyebrow" data-host-probe="eyebrow">Inicio</p><h1 data-host-probe="title">Rosa</h1>
<p data-host-probe="text">Sus hijos y sus espacios.</p><button data-host-probe="button">Responder</button>
<section class="panel" data-host-probe="panel">Un panel del anfitrión</section></main>
<div id="world-root"></div>
</body></html>`;

const PROPS = [
  "color",
  "background-color",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "outline-color",
  "border-top-color",
  "border-radius",
  "opacity",
  "transform",
  "filter",
  "z-index",
  "overflow",
  "position",
  "width",
  "height",
];

/** What the world renders: a threshold, a panel with its step, an icon and a host island. */
function worldMarkup(stage: Stage, variant: WorldVariant): string {
  return renderToStaticMarkup(
    h(StageScope, {
      stage,
      variant,
      enter: true,
      "data-test-world": "",
      children: [
        h(
          "header",
          { key: "t", className: "fp-threshold" },
          h("p", { className: "fp-world-name" }, "Thiago"),
        ),
        h(
          "section",
          { key: "p", className: "fp-panel", style: { padding: 24 } },
          h(StageIcon, { name: "bienestar", stage, size: 48 }),
          h("h3", { className: "fp-panel-title" }, "Bienestar"),
          h("p", { className: "fp-panel-line fp-enter" }, "Vino los cinco días."),
          h(StageStep),
        ),
        h(HostIsland, { key: "i", "data-test-island": "", children: h("p", null, "Isla") }),
      ],
    }),
  );
}

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

describe("StageScope mounts and unmounts with no residue on the host", () => {
  const cases = STAGES.flatMap((stage) =>
    (["familia", "puerta", "personal"] as const).map((variant) => [stage, variant] as const),
  );

  it.each(cases)("%s · %s", async (stage, variant) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent(HOST);
    await page.evaluate(() => window.scrollTo(0, 120));

    const snapshot = () =>
      page.evaluate((props: string[]) => {
        const de = document.documentElement;
        const tokens: string[] = [];
        for (const sheet of [...document.styleSheets])
          for (const rule of [...sheet.cssRules])
            if (rule instanceof CSSStyleRule && rule.selectorText === ":root")
              for (const p of [...rule.style]) if (p.startsWith("--")) tokens.push(p);
        const read = (el: Element, own = props) => {
          const cs = getComputedStyle(el);
          return own.map((p) => `${p}:${cs.getPropertyValue(p)}`);
        };
        // The document grows by the world's height while it is open: that is the world, not
        // residue. Everything else about <html> and <body> must hold.
        const box = props.filter((p) => p !== "width" && p !== "height");
        const probes: Record<string, string[]> = {};
        document.querySelectorAll<HTMLElement>("[data-host-probe]").forEach((el) => {
          const box = el.getBoundingClientRect();
          probes[el.dataset.hostProbe!] = [
            ...read(el),
            `box:${box.x},${box.y},${box.width},${box.height}`,
          ];
        });
        return {
          html: [...de.attributes].map((a) => `${a.name}=${a.value}`).sort(),
          body: [...document.body.attributes].map((a) => `${a.name}=${a.value}`).sort(),
          tokens: tokens
            .sort()
            .map((t) => `${t}=${getComputedStyle(de).getPropertyValue(t).trim()}`),
          htmlStyle: read(de, box),
          bodyStyle: read(document.body, box),
          scroll: [window.scrollX, window.scrollY],
          probes,
        };
      }, PROPS);

    const before = await snapshot();
    expect(before.scroll).toEqual([0, 120]);
    expect(before.tokens.length).toBeGreaterThan(40);
    expect(Object.keys(before.probes)).toHaveLength(9);

    // Mount, as React would: the scope's element and its subtree, nothing else.
    await page.evaluate(
      (html: string) => {
        document.getElementById("world-root")!.innerHTML = html;
      },
      worldMarkup(stage, variant),
    );
    const during = await snapshot();

    // The stylesheet is live: the world computes its own surface on its own element.
    const world = await page.evaluate(() => {
      const el = document.querySelector("[data-test-world]")!;
      const panel = el.querySelector(".fp-panel")!;
      const island = el.querySelector("[data-test-island]")!;
      return {
        ground: getComputedStyle(el).backgroundColor,
        panel: getComputedStyle(panel).backgroundColor,
        island: [getComputedStyle(island).color, getComputedStyle(island).backgroundColor],
        host: [
          getComputedStyle(document.body).color,
          getComputedStyle(document.body).backgroundColor,
        ],
        name: getComputedStyle(el.querySelector(".fp-world-name")!).fontFamily,
      };
    });
    const expected: Record<Stage, Record<WorldVariant, string>> = {
      early_years: {
        familia: "rgb(169, 214, 193)",
        puerta: "rgba(0, 0, 0, 0)",
        personal: "rgb(241, 236, 224)",
      },
      global_primary: {
        familia: "rgb(250, 247, 239)",
        puerta: "rgba(0, 0, 0, 0)",
        personal: "rgb(241, 236, 224)",
      },
      global_secondary: {
        familia: "rgb(40, 40, 43)",
        puerta: "rgba(0, 0, 0, 0)",
        personal: "rgb(241, 236, 224)",
      },
    };
    expect(world.ground).toBe(expected[stage][variant]);
    expect(world.name).toContain("Cormorant Garamond");
    expect(world.panel).not.toBe("rgba(0, 0, 0, 0)");
    // A neutral island inside the world computes the host's ink and ground.
    expect(world.island).toEqual(world.host);

    // Unmount.
    await page.evaluate(() => {
      document.getElementById("world-root")!.replaceChildren();
    });
    const after = await snapshot();

    expect(during).toEqual(before);
    expect(after).toEqual(before);
    expect(await page.locator("[data-stage-world]").count()).toBe(0);
    await page.close();
  });
});
