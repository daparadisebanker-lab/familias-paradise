// Interface typeface end to end: the face chosen in src/app/typeface.ts draws the interface
// text, and «º» and «ª» (every «4.º B») come from the configured source, never from a system
// font. The browser reports which font actually painted each node (Chrome DevTools
// Protocol, CSS.getPlatformFontsForNode), so a missing glyph shows up as a fallback here.
// Run by `pnpm test:e2e`. Fictional seed only.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { assert, BASE, chromium, finish, persona, PHONE, resetDemo, step } from "./lib.mjs";

const config = readFileSync(join(process.cwd(), "src/app/typeface.ts"), "utf8");
const face = /interface:\s*"(\w+)"/.exec(config)?.[1];
const ordinals = /ordinals:\s*"(\w+)"/.exec(config)?.[1];
assert.ok(face && ordinals, "src/app/typeface.ts names an interface face and an ordinal source");

const HANKEN = "Hanken Grotesk";
const UNCUT = "Uncut Sans Paradise";
const textFace = face === "uncut" ? UNCUT : HANKEN;
const ordinalFace = face === "uncut" && ordinals === "derived" ? UNCUT : HANKEN;
// The browser names a face by family and weight («Hanken Grotesk SemiBold»): match the family.
const isFace = (name, family) => name === family || name.startsWith(`${family} `);
console.log(`typeface: ${face}, ordinals: ${ordinals}`);

const browser = await chromium.launch();
await resetDemo(browser);

/** Fonts that painted the interface text on the open page, and the fonts for «º ª». */
async function paintedFonts(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  // Mark interface-face elements that hold «º» or «ª», and add a probe holding only those two
  // characters beside the first one, so its font can be read on its own.
  const marked = await page.evaluate(async () => {
    const ui = getComputedStyle(document.body).fontFamily;
    const hits = [...document.querySelectorAll("body *")].filter(
      (el) =>
        el.getClientRects().length > 0 &&
        !["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"].includes(el.tagName) &&
        getComputedStyle(el).fontFamily === ui &&
        [...el.childNodes].some((n) => n.nodeType === 3 && /[ºª]/.test(n.textContent)),
    );
    hits.forEach((el, i) => el.setAttribute("data-typeface-probe", String(i)));
    if (hits[0]) {
      const probe = document.createElement("span");
      probe.id = "typeface-ordinals-probe";
      probe.textContent = "ºª";
      hits[0].append(probe);
    }
    await document.fonts.ready;
    return hits.length;
  });
  const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
  // The protocol reports fonts on text nodes, so collect the text children of marked elements.
  const textNodes = (match) => {
    const ids = [];
    const walk = (node) => {
      const attrs = node.attributes ?? [];
      const own = [];
      for (let i = 0; i < attrs.length; i += 2) own.push([attrs[i], attrs[i + 1]]);
      if (own.some(match))
        for (const child of node.children ?? []) if (child.nodeType === 3) ids.push(child.nodeId);
      for (const child of node.children ?? []) walk(child);
    };
    walk(root);
    return ids;
  };
  const fontsOf = async (match) => {
    const names = new Set();
    for (const nodeId of textNodes(match)) {
      const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      for (const f of fonts) names.add(f.familyName);
    }
    return names;
  };
  const text = await fontsOf(([name]) => name === "data-typeface-probe");
  const probe = await fontsOf(
    ([name, value]) => name === "id" && value === "typeface-ordinals-probe",
  );
  await cdp.detach();
  return { marked, text, probe };
}

let seen = 0;

async function check(who, paths) {
  const { ctx, page } = await persona(browser, who, { viewport: PHONE });
  for (const path of paths) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const { marked, text, probe } = await paintedFonts(page);
    if (!marked) continue;
    assert.ok(text.size > 0 && probe.size > 0, `${path}: the browser reported the painted fonts`);
    seen += marked;
    for (const name of text)
      assert.ok(
        isFace(name, textFace) || isFace(name, ordinalFace),
        `${path}: interface text painted in ${name}`,
      );
    assert.ok(
      probe.size > 0 && [...probe].every((name) => isFace(name, ordinalFace)),
      `${path}: «º ª» painted in ${[...probe].join(", ")}`,
    );
  }
  await ctx.close();
}

await step(`family pages draw «º ª» in ${ordinalFace}`, () =>
  check("Rosa Torres", ["/", "/cuenta", "/hilo"]),
);
await step(`staff pages draw «º ª» in ${ordinalFace}`, () =>
  check("Lucía M.", ["/docente/panel", "/docente/revision", "/docente/captura"]),
);

await step(`office pages draw «º ª» in ${ordinalFace}`, () =>
  check("Karen L.", ["/admin/secciones", "/admin/nomina", "/admin/vinculos"]),
);

await step("at least one «º» or «ª» in the interface face was checked", () =>
  assert.ok(seen > 0, "no interface text with «º» or «ª» was found"),
);

await browser.close();
finish();
