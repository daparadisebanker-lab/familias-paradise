// The family's espacios on Inicio (owner's brief §2–§3): eight panels for a Global Primary
// child, each with a live sentence and its source; the child switch moves the panels to
// another child; a Global Secondary child's Futuro opens Paradise Ascend and an Early Years
// child's does not; every panel leads to a real page, and each page leads to the others.
// Run by `pnpm test:e2e`. Fictional seed only.
import { createHash } from "node:crypto";

import {
  assert,
  BASE,
  chromium,
  DESKTOP,
  fetchAs,
  finish,
  persona,
  PHONE,
  resetDemo,
  step,
  watchErrors,
} from "./lib.mjs";

/** The seed's deterministic ids (src/seed/ids.ts). */
function seedId(name) {
  const h = createHash("sha256").update(`familias-paradise-seed:${name}`).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
const VALENTINA = seedId("student:valentina");
const MATEO = seedId("student:mateo");
const THIAGO = seedId("student:thiago");

const SPACES = [
  "bienestar",
  "aprendizajes",
  "mapa",
  "futuro",
  "comunicacion",
  "resumen",
  "ruta",
  "comunidad",
];

const browser = await chromium.launch();
const errors = [];
await resetDemo(browser);

/** The panels of the child on screen: key, href, state and sentence. */
async function panels(page) {
  return page.locator("#espacios [data-space]").evaluateAll((as) =>
    as.map((a) => ({
      key: a.dataset.space,
      href: a.getAttribute("href"),
      state: a.dataset.spaceState,
      sentence: a.querySelector("[data-space-sentence]")?.textContent?.trim() ?? "",
      source: a.querySelector("[data-space-source]")?.textContent?.trim() ?? "",
      height: a.getBoundingClientRect().height,
    })),
  );
}

await step(
  "Inicio shows eight panels for a Global Primary child, each with a live sentence",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
    watchErrors(page, errors);
    await page.goto(`${BASE}/?hijo=${VALENTINA}`, { waitUntil: "networkidle" });
    const section = page.locator("#espacios");
    assert.equal(await section.getAttribute("data-spaces"), VALENTINA);
    const list = await panels(page);
    assert.deepEqual(
      list.map((p) => p.key),
      SPACES,
    );
    for (const p of list) {
      assert.ok(p.sentence.length > 10, `${p.key} has a sentence`);
      assert.ok(p.source.length > 3, `${p.key} has a source`);
      assert.ok(p.height >= 160, `${p.key} is at least 160 px tall (${p.height})`);
      assert.doesNotMatch(p.sentence, /herramienta|ventana/i);
    }
    const by = Object.fromEntries(list.map((p) => [p.key, p]));
    assert.equal(by.bienestar.sentence, "Asistió dieciocho días de mayo, sin faltas.");
    assert.equal(by.mapa.sentence, "Valentina comparte dos metas con ustedes: Ser y Oficio.");
    assert.equal(by.futuro.state, "por_venir");
    assert.match(by.comunidad.sentence, /Reunión de aula con las familias/);
    // The panels sit under the next Momento.
    const order = await page.evaluate(() => {
      const a = document.querySelector("[data-next-momento]");
      const b = document.querySelector("#espacios");
      return a && b ? a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING : 0;
    });
    assert.ok(order, "the espacios sit under «Próximo Momento»");
    await ctx.close();
  },
);

await step(
  "the child switch moves the panels; Futuro opens Ascend only in Global Secondary",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: DESKTOP });
    watchErrors(page, errors);
    await page.goto(`${BASE}/?hijo=${VALENTINA}`, { waitUntil: "networkidle" });
    const sw = page.locator("[data-child-switch]");
    assert.equal(await sw.locator("a").count(), 3);
    await sw.locator(`a[data-child="${MATEO}"]`).click();
    await page.waitForURL((u) => u.search.includes(MATEO));
    await page.locator(`#espacios[data-spaces="${MATEO}"]`).waitFor();
    assert.equal(await sw.locator(`a[data-child="${MATEO}"]`).getAttribute("aria-current"), "true");
    const futuro = page.locator('#espacios [data-space="futuro"]');
    assert.equal(await futuro.getAttribute("href"), `/ascend/${MATEO}`);
    await futuro.click();
    await page.waitForURL(`**/ascend/${MATEO}`);
    assert.match(await page.locator("h1").innerText(), /Mateo/);

    await page.goto(`${BASE}/?hijo=${THIAGO}`, { waitUntil: "networkidle" });
    const ey = page.locator('#espacios [data-space="futuro"]');
    assert.equal(await ey.getAttribute("href"), `/futuro/${THIAGO}`);
    assert.match(await ey.innerText(), /Llega en Global Secondary/i);
    await ey.click();
    await page.waitForURL(`**/futuro/${THIAGO}`);
    assert.doesNotMatch(page.url(), /\/ascend\//);
    assert.match(await page.locator("h1").innerText(), /Llega en Global Secondary/);
    // Thiago's map is «Mi camino».
    await page.goto(`${BASE}/?hijo=${THIAGO}`, { waitUntil: "networkidle" });
    assert.match(await page.locator('#espacios [data-space="mapa"]').innerText(), /Mi camino/);
    await ctx.close();
  },
);

await step("every panel leads to a real page, and every page to the other spaces", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
  watchErrors(page, errors);
  await page.goto(`${BASE}/?hijo=${VALENTINA}`, { waitUntil: "networkidle" });
  const list = await panels(page);
  for (const p of list) {
    const res = await page.goto(`${BASE}${p.href}`, { waitUntil: "networkidle" });
    assert.equal(res?.status(), 200, `${p.key} → ${p.href}`);
    assert.equal(await page.locator("h1").count(), 1, `${p.key}: one h1`);
    const nav = page.locator("[data-spaces-nav]");
    assert.equal(await nav.locator("[data-space-link]").count(), 8, `${p.key}: the spaces nav`);
    assert.equal(
      await nav.locator(`[data-space-link="${p.key}"]`).getAttribute("aria-current"),
      "page",
    );
    const text = await page.locator("body").innerText();
    assert.doesNotMatch(text, /\bherramientas?\b|\bventanas?\b/i, p.key);
  }
  await ctx.close();
});

await step("a private goal never reaches the family's Mapa Personal", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
  for (const [id, hidden] of [
    [VALENTINA, ["Cumplir mi cargo en el huerto", "Proponer una mejora para el huerto"]],
    [MATEO, ["Contar en casa lo que me preocupa"]],
  ]) {
    await page.goto(`${BASE}/mapa/${id}`, { waitUntil: "networkidle" });
    const html = await page.content();
    for (const text of hidden) assert.ok(!html.includes(text), `private goal on /mapa: ${text}`);
  }
  await ctx.close();
});

await step("another family's child is a 404 on every space page", async () => {
  const { ctx, page } = await persona(browser, "Carmen Paredes", { viewport: PHONE });
  for (const path of ["bienestar", "mapa", "futuro", "resumen"]) {
    const res = await fetchAs(page, `/${path}/${VALENTINA}`);
    assert.equal(res.status, 404, `/${path}/<Valentina> as another family`);
  }
  // The family-level spaces fall back to the guardian's own child, never another's.
  await page.goto(`${BASE}/comunicacion?hijo=${VALENTINA}`, { waitUntil: "networkidle" });
  assert.doesNotMatch(await page.locator("h1").innerText(), /Valentina/);
  await ctx.close();
});

assert.deepEqual(errors, []);
await browser.close();
finish();
