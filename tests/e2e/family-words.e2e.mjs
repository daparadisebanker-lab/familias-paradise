// The words families and students read, on every page they can reach (owner's decision 4).
//
// Signs in as a family with three children (Rosa Torres: Valentina, Mateo, Thiago) and as a
// student (Mateo), and crawls every page reachable by links from their home pages, staying
// inside their own areas. On each page the visible text (document.body.innerText: no URLs,
// no attributes) must not contain the names of the school's internal documents: «Reglamento
// Interno», «Plan Anual de Trabajo», «PEI» (staff screens may name them; families never),
// and the product is never called a «ventana» nor its parts «herramientas»: the weekly piece
// is the «Momento de la semana» and the parts are «espacios». URLs (/ventana/…,
// /estudiante/ventanas) and attributes keep the old word on purpose; only text is checked.
//
// Run by `pnpm test:e2e` (tests/e2e/run.mjs). Fictional seed only.
import { assert, BASE, chromium, finish, persona, PHONE, resetDemo, step } from "./lib.mjs";

/** What no family or student page may say, each with why. */
const FORBIDDEN = [
  { re: /Reglamento\s+Interno/i, why: "internal document name (decision 4)" },
  { re: /Plan\s+Anual\s+de\s+Trabajo/i, why: "internal document name (decision 4)" },
  { re: /\bPEI\b/, why: "internal document name (decision 4)" },
  { re: /Proyecto\s+Educativo\s+Institucional/i, why: "internal document name (decision 4)" },
  { re: /\bventanas?\b/i, why: "the weekly piece is the «Momento de la semana»" },
  { re: /\bherramientas?\b/i, why: "families read «espacios», never «herramientas»" },
];

/** Paths a crawl may follow for this area. Downloads and media are not pages. */
const FAMILY = (p) =>
  (p === "/" ||
    /^\/(ventana|hilo|espacios|aprendizajes|ascend|calendario|cuenta|bienestar|mapa|futuro|comunicacion|resumen|ruta|comunidad)(\/|$)/.test(
      p,
    )) &&
  !/^\/cuenta\/datos/.test(p) &&
  !/\/medio\//.test(p);
const STUDENT = (p) => /^\/estudiante(\/|$)/.test(p);

/**
 * Visit `start` and every page linked from it, breadth first, within `allowed`, at most
 * `max` pages; return [{ path, text }] with each page's visible text.
 */
async function crawl(page, starts, allowed, max = 60) {
  const seen = new Set();
  const queue = [...starts];
  const pages = [];
  while (queue.length && pages.length < max) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    if (!res || res.status() >= 400) continue;
    const here = new URL(page.url());
    if (!allowed(here.pathname)) continue;
    pages.push({ path, text: await page.locator("body").innerText() });
    const hrefs = await page
      .locator("a[href]")
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    for (const href of hrefs) {
      if (!href || href.startsWith("#") || /^(mailto|tel|whatsapp|sms):/.test(href)) continue;
      const url = new URL(href, `${BASE}${path}`);
      if (url.origin !== new URL(BASE).origin) continue;
      const next = url.pathname + url.search;
      if (allowed(url.pathname) && !seen.has(next)) queue.push(next);
    }
  }
  return pages;
}

/** Every forbidden word on every page, as "path: word (why)". */
function offences(pages, forbidden = FORBIDDEN) {
  const found = [];
  for (const { path, text } of pages) {
    for (const { re, why } of forbidden) {
      const m = re.exec(text);
      if (m) found.push(`${path}: «${m[0]}» (${why})`);
    }
  }
  return found;
}

const browser = await chromium.launch();
await resetDemo(browser);

await step("no family page names internal documents, «ventana» or «herramienta»", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
  // Each child's world and spaces, whether or not a page links them yet. Inicio's doors
  // name the children (/espacios/[id]).
  await page.goto(`${BASE}/`);
  const ids = [
    ...new Set(
      (
        await page
          .locator("[data-doors] a.fp-door-link")
          .evaluateAll((as) => as.map((a) => a.getAttribute("href")))
      ).map((h) => h.split("/")[2].split("?")[0]),
    ),
  ];
  assert.equal(ids.length, 3, "three doors on Inicio");
  const spaces = ids.flatMap((id) => [
    `/espacios/${id}`,
    `/hilo/${id}`,
    `/bienestar/${id}`,
    `/aprendizajes/${id}`,
    `/mapa/${id}`,
    `/futuro/${id}`,
    `/ascend/${id}`,
    `/comunicacion?hijo=${id}`,
    `/resumen/${id}`,
    `/ruta?hijo=${id}`,
    `/comunidad?hijo=${id}`,
  ]);
  const pages = await crawl(page, ["/", "/calendario", ...spaces], FAMILY, 120);
  assert.ok(pages.length >= 8, `crawled only ${pages.length} family pages`);
  for (const kind of [
    "/espacios/",
    "/hilo/",
    "/aprendizajes/",
    "/calendario",
    "/ventana/",
    "/bienestar/",
    "/mapa/",
    "/futuro/",
    "/comunicacion",
    "/resumen/",
    "/ruta",
    "/comunidad",
  ])
    assert.ok(
      pages.some((p) => p.path.startsWith(kind)),
      `the crawl reached no ${kind} page`,
    );
  assert.deepEqual(offences(pages), []);
  await ctx.close();
});

await step("no student page names internal documents, «ventana» or «herramienta»", async () => {
  const { ctx, page } = await persona(browser, "student:mateo", { viewport: PHONE });
  const pages = await crawl(page, ["/estudiante"], STUDENT);
  assert.ok(pages.length >= 4, `crawled only ${pages.length} student pages`);
  assert.ok(pages.some((p) => p.path.startsWith("/estudiante/aprendizajes")));
  assert.deepEqual(offences(pages), []);
  await ctx.close();
});

await browser.close();
finish();
