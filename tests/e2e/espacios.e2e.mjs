// The family's espacios (owner's brief §2–§3, DESIGN_GUIDE §13): Inicio opens one stage door
// per child; each door enters that child's world (/espacios/[id]), where the eight spaces are
// the stage's panels, each with a live sentence and its source. A Global Secondary child's
// Futuro opens Paradise Ascend and an Early Years child's does not; every panel leads to a
// real page inside the same world, and each page leads to the others and back.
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
      href: a.querySelector("a.fp-panel-link")?.getAttribute("href") ?? null,
      state: a.dataset.spaceState,
      sentence: a.querySelector("[data-space-sentence]")?.textContent?.trim() ?? "",
      source: a.querySelector("[data-space-source]")?.textContent?.trim() ?? "",
      height: a.getBoundingClientRect().height,
    })),
  );
}

await step(
  "Inicio opens one stage door per child, eldest first, into that child's world",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
    watchErrors(page, errors);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const doors = await page
      .locator("[data-doors] a.fp-door-link")
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    assert.deepEqual(doors, [
      `/espacios/${MATEO}`,
      `/espacios/${VALENTINA}`,
      `/espacios/${THIAGO}`,
    ]);
    const stages = await page
      .locator("[data-doors] [data-world-variant='puerta']")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-stage-world")));
    assert.deepEqual(stages, ["global-secondary", "global-primary", "early-years"]);
    // The old child switch and «?hijo=» panels are gone from Inicio; «?hijo=» now opens the world.
    assert.equal(await page.locator("[data-child-switch]").count(), 0);
    assert.equal(await page.locator("#espacios").count(), 0);
    await page.goto(`${BASE}/?hijo=${VALENTINA}`, { waitUntil: "networkidle" });
    assert.ok(page.url().endsWith(`/espacios/${VALENTINA}`), page.url());
    // Entering through the door lands in the world, which leads back to Inicio.
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.locator(`[data-doors] a.fp-door-link[href="/espacios/${THIAGO}"]`).click();
    await page.waitForURL(`**/espacios/${THIAGO}`);
    await page.locator(`[data-world-root][data-stage-world="early-years"]`).waitFor();
    assert.match(await page.locator("h1").innerText(), /Thiago/);
    await ctx.close();
  },
);

await step(
  "Valentina's world shows eight panels of Global Primary, each with a live sentence",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
    watchErrors(page, errors);
    await page.goto(`${BASE}/espacios/${VALENTINA}`, { waitUntil: "networkidle" });
    assert.equal(
      await page.locator("[data-world-root]").getAttribute("data-stage-world"),
      "global-primary",
    );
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
    // The panels sit under this week's Momento, and the year and the dates under them.
    const order = await page.evaluate(() => {
      const a = document.querySelector("[data-world-momento]");
      const b = document.querySelector("#espacios");
      const c = document.querySelector("[data-world-year]");
      const after = (x, y) =>
        x && y ? x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING : 0;
      return Boolean(after(a, b) && after(b, c));
    });
    assert.ok(order, "Momento, then the espacios, then the year");
    await ctx.close();
  },
);

await step(
  "each child's world holds their panels; Futuro opens Ascend only in Global Secondary",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: DESKTOP });
    watchErrors(page, errors);
    await page.goto(`${BASE}/espacios/${MATEO}`, { waitUntil: "networkidle" });
    await page.locator(`#espacios[data-spaces="${MATEO}"]`).waitFor();
    assert.equal(
      await page.locator("[data-world-root]").getAttribute("data-stage-world"),
      "global-secondary",
    );
    const futuro = page.locator('#espacios [data-space="futuro"] a.fp-panel-link');
    assert.equal(await futuro.getAttribute("href"), `/ascend/${MATEO}`);
    await futuro.click();
    await page.waitForURL(`**/ascend/${MATEO}`);
    assert.match(await page.locator("h1").innerText(), /Mateo/);
    // Ascend is inside Mateo's world, and its band leads back to his spaces.
    assert.equal(
      await page.locator("[data-world-root]").getAttribute("data-stage-world"),
      "global-secondary",
    );
    await page.locator("[data-world-band] a", { hasText: "Los espacios de Mateo" }).click();
    await page.waitForURL(`**/espacios/${MATEO}`);

    await page.goto(`${BASE}/espacios/${THIAGO}`, { waitUntil: "networkidle" });
    const ey = page.locator('#espacios [data-space="futuro"]');
    assert.equal(await ey.locator("a.fp-panel-link").getAttribute("href"), `/futuro/${THIAGO}`);
    assert.match(await ey.innerText(), /Llega en Global Secondary/i);
    await ey.locator("a.fp-panel-link").click();
    await page.waitForURL(`**/futuro/${THIAGO}`);
    assert.doesNotMatch(page.url(), /\/ascend\//);
    assert.match(await page.locator("h1").innerText(), /Llega en Global Secondary/);
    // Thiago's map is «Mi camino».
    await page.goto(`${BASE}/espacios/${THIAGO}`, { waitUntil: "networkidle" });
    assert.match(await page.locator('#espacios [data-space="mapa"]').innerText(), /Mi camino/);
    // Ascend is Global Secondary only: Thiago's is a 404.
    const res = await fetchAs(page, `/ascend/${THIAGO}`);
    assert.equal(res.status, 404);
    await ctx.close();
  },
);

await step("every panel leads to a real page, and every page to the other spaces", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
  watchErrors(page, errors);
  await page.goto(`${BASE}/espacios/${VALENTINA}`, { waitUntil: "networkidle" });
  const list = await panels(page);
  assert.equal(list.length, 8, "eight panels to follow");
  const PER_CHILD = ["bienestar", "aprendizajes", "mapa", "futuro", "resumen"];
  for (const p of list) {
    const res = await page.goto(`${BASE}${p.href}`, { waitUntil: "networkidle" });
    assert.equal(res?.status(), 200, `${p.key} → ${p.href}`);
    assert.equal(await page.locator("h1").count(), 1, `${p.key}: one h1`);
    // A space of one child lives in the child's world; the family spaces stay on the host.
    const world = page.locator("[data-world-root]");
    if (PER_CHILD.includes(p.key)) {
      assert.equal(await world.getAttribute("data-stage-world"), "global-primary", p.key);
      assert.equal(await world.getAttribute("data-world-place"), p.key);
    } else {
      assert.equal(await world.count(), 0, `${p.key} stays on the host`);
    }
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
  for (const path of [
    "espacios",
    "bienestar",
    "aprendizajes",
    "mapa",
    "futuro",
    "resumen",
    "hilo",
  ]) {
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
