// Paradise Ascend end to end: the three scenarios of «Tres recorridos de Ascend» on /dev,
// each as the family, the student and the tutor; the student notes a question and the tutor
// records a conversation; leadership reads counts only; Early Years shows nothing about
// Ascend. Run by `pnpm test:e2e`. Fictional seed only.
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

const browser = await chromium.launch();
const errors = [];
await resetDemo(browser);

/** Sign in from the scenario card on /dev (kind: guardian, student or staff). */
async function scenario(name, kind, area, viewport = PHONE) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  watchErrors(page, errors);
  await page.goto(`${BASE}/dev`);
  const form = page
    .locator("#ascend li", { hasText: name })
    .locator(`form:has(input[name="kind"][value="${kind}"])`);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/dev")),
    form.getByRole("button", { name: area, exact: true }).click(),
  ]);
  return { ctx, page };
}

const noSideScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const text = (page) => page.locator("main").innerText();

await step(
  "/dev names the three Ascend scenarios, each with family, student and tutor",
  async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(`${BASE}/dev`);
    const cards = page.locator("#ascend li");
    assert.equal(await cards.count(), 3);
    for (const name of ["Naomi", "Noelia", "Mateo"]) {
      const card = cards.filter({ hasText: name });
      for (const kind of ["guardian", "student", "staff"])
        assert.equal(await card.locator(`input[name="kind"][value="${kind}"]`).count(), 1, kind);
    }
    await ctx.close();
  },
);

await step("every button of the three scenario cards lands on its screen", async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dev`);
  const buttons = await page.locator("#ascend form").evaluateAll((fs) =>
    fs.flatMap((f) =>
      [...f.querySelectorAll('button[name="next"]')].map((b) => ({
        kind: f.querySelector('input[name="kind"]').value,
        id: f.querySelector('input[name="id"]').value,
        next: b.value,
      })),
    ),
  );
  await ctx.close();
  assert.equal(buttons.length, 15);
  for (const b of buttons) {
    const c = await browser.newContext();
    const p = await c.newPage();
    await p.goto(`${BASE}/dev`);
    const form = p.locator(
      `#ascend form:has(input[name="kind"][value="${b.kind}"]):has(input[name="id"][value="${b.id}"])`,
    );
    await Promise.all([
      p.waitForURL((u) => !u.pathname.startsWith("/dev")),
      form.locator(`button[name="next"][value="${b.next}"]`).click(),
    ]);
    const r = await p.request.get(`${BASE}${b.next}`);
    assert.equal(r.status(), 200, `${b.kind} → ${b.next}`);
    assert.equal(new URL(r.url()).pathname, b.next.split("?")[0], `${b.kind} → ${b.next}`);
    await c.close();
  }
});

await step("Naomi (5.º) sees her path far along, with her plan abroad, on a phone", async () => {
  const { ctx, page } = await scenario("Naomi", "student", "Ascend");
  assert.equal(new URL(page.url()).pathname, "/estudiante/ascend");
  const t = await text(page);
  assert.match(t, /Mi camino/i);
  assert.match(t, /Madrid/);
  assert.match(t, /No es una calificación/);
  assert.doesNotMatch(t, /%/);
  assert.ok(
    await page
      .getByRole("list", { name: /Mi camino en Paradise Ascend/ })
      .first()
      .isVisible(),
  );
  assert.ok(await noSideScroll(page), "no sideways scroll at 390 px");
  await ctx.close();
});

await step("Naomi notes an open question and it appears on her path", async () => {
  const { ctx, page } = await scenario("Naomi", "student", "Ascend", DESKTOP);
  await page.getByLabel("Pregunta abierta").check();
  await page.getByLabel("En una frase").fill("¿Cuándo cierran las postulaciones en Madrid?");
  await page.getByRole("button", { name: "Anotar" }).click();
  await page.getByRole("status").filter({ hasText: "Guardado" }).waitFor();
  await page.reload();
  assert.match(await text(page), /¿Cuándo cierran las postulaciones en Madrid\?/);
  await ctx.close();
});

await step("Naomi's family reads the same path, and what they can do next", async () => {
  const { ctx, page } = await scenario("Naomi", "guardian", "Ascend", DESKTOP);
  const t = await text(page);
  assert.match(t, /El camino de Naomi/);
  assert.match(t, /Lo que puede hacer usted/);
  assert.match(t, /¿Cuándo cierran las postulaciones en Madrid\?/);
  assert.match(t, /incluido en la pensión de Global Secondary/);
  await ctx.close();
});

await step("Noelia (4.º) decides in Peru; the three routes stay side by side", async () => {
  const { ctx, page } = await scenario("Noelia", "guardian", "Ascend", DESKTOP);
  await page.getByRole("heading", { name: "El extranjero" }).first().waitFor();
  const routes = page.locator("section", { hasText: "Las tres rutas" }).last().locator("h3");
  assert.deepEqual(await routes.allInnerTexts(), [
    "Tacna",
    "Otra ciudad del Perú",
    "El extranjero",
  ]);
  assert.match(await text(page), /Arequipa/);
  assert.ok(await noSideScroll(page));
  await ctx.close();
});

await step(
  "Noelia's tutor records a conversation and sees the section as a list, not a ranking",
  async () => {
    const { ctx, page } = await scenario("Noelia", "staff", "Su página", DESKTOP);
    const ascend = page.locator("#ascend");
    await ascend.getByLabel(/Conversación en tutoría/).check();
    await ascend.locator('select[name="step"]').selectOption("familia");
    await ascend
      .getByLabel("Qué pasó, en una frase")
      .fill("Preparamos juntas la reunión con su familia sobre presupuesto.");
    await ascend.getByRole("button", { name: "Registrar" }).click();
    await ascend.getByRole("status").filter({ hasText: "Guardado" }).waitFor();
    await page.goto(
      `${BASE}${await page.locator('a:has-text("Paradise Ascend en la sección")').first().getAttribute("href")}`,
    );
    const t = await text(page);
    assert.match(t, /cada estudiante, por nombre/i);
    assert.doesNotMatch(t, /%/);
    const names = await page.locator('section[aria-labelledby="lista"] li a').allInnerTexts();
    assert.equal(names.length, 15);
    assert.deepEqual(
      names,
      [...names].sort((a, b) => a.localeCompare(b, "es")),
    );
    await ctx.close();
  },
);

await step("Mateo (3.º) has not decided, and the screens say that is normal", async () => {
  const student = await scenario("Mateo", "student", "Ascend");
  assert.match(await text(student.page), /Todavía no ha decidido, y está bien/);
  await student.ctx.close();
  const family = await scenario("Mateo", "guardian", "Hilo", DESKTOP);
  const teaser = family.page.locator('section[aria-labelledby="ascend-hilo"]');
  assert.match(await teaser.innerText(), /todavía explora, y es lo normal/);
  await family.ctx.close();
});

await step("Early Years shows nothing about Ascend; its Ascend page is a 404", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres Mamani", { viewport: DESKTOP });
  for (const [key, gs] of [
    ["valentina", false],
    ["thiago", false],
    ["mateo", true],
  ]) {
    const id = seedId(`student:${key}`);
    await page.goto(`${BASE}/hilo/${id}`);
    const teaser = await page.locator('section[aria-labelledby="ascend-hilo"]').count();
    assert.equal(teaser, gs ? 1 : 0, `${key}: Ascend on the thread`);
    if (!gs) assert.doesNotMatch(await text(page), /Ascend/);
    const r = await fetchAs(page, `/ascend/${id}`);
    assert.equal(r.status, gs ? 200 : 404, `${key}: /ascend/…`);
  }
  await ctx.close();
});

await step("leadership reads Ascend in whole numbers, by step and by route", async () => {
  const { ctx, page } = await persona(browser, "Prof. Teresa N.", { viewport: DESKTOP });
  if (!page.url().includes("/direccion")) await page.goto(`${BASE}/direccion`);
  const section = page.locator('section[aria-labelledby="ascend"]');
  await section.waitFor();
  const t = await section.innerText();
  assert.match(t, /POR PASO/i);
  assert.match(t, /POR RUTA/i);
  assert.doesNotMatch(t, /%/);
  // Every count carries its whole, as on the rest of /direccion: the 66 students of Global
  // Secondary in seed revision 3.
  assert.match(t, /\b\d+ de 66\s+todavía sin una\s+decisión/);
  assert.match(t, /\b\d+ de 66\b[\s\S]{0,40}?con algo registrado sobre esta ruta/);
  await ctx.close();
});

await step("no page errors", async () => {
  assert.deepEqual(errors, []);
});

await browser.close();
finish();
