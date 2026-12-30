// Admission end to end (E13-01, migration 1008): the office invites a family, the family opens
// its link and answers, the office writes what it saw, somebody else approves the exact
// words, and only then does the family read them. Then it deletes everything.
import {
  assert,
  BASE,
  chromium,
  DESKTOP,
  finish,
  persona,
  PHONE,
  resetDemo,
  step,
  watchErrors,
} from "./lib.mjs";

const browser = await chromium.launch();
await resetDemo(browser);
const errors = [];
const at = "Jueves 10:00";
const office = await persona(browser, "Karen L.", { at, viewport: DESKTOP });
const lead = await persona(browser, "Prof. Teresa N.", { at, viewport: DESKTOP });
const tutor = await persona(browser, "Prof. Lucía M.", { at, viewport: PHONE });
const famCtx = await browser.newContext({ viewport: PHONE });
const fam = { page: await famCtx.newPage() };
await fam.page.goto(`${BASE}/dev`);
for (const p of [office, lead, tutor, fam]) watchErrors(p.page, errors);
const text = (p) => p.page.locator("main").innerText();
const card = (p, name) => p.page.locator(`[data-family="${name}"]`);
const SAW = "Leo puso las piedras en fila, de la más clara a la más oscura, y cambió dos de lugar.";
let link = "";
let file = "";

await step("a tutor does not enter admission", async () => {
  await tutor.page.goto(`${BASE}/admision`);
  assert.doesNotMatch(await tutor.page.locator("body").innerText(), /Familia Linares/);
});

await step(
  "the office prepares an invitation, and a refused save keeps what was typed",
  async () => {
    const { page } = office;
    await page.goto(`${BASE}/admision`);
    await page.getByRole("link", { name: "Invitar a una familia" }).click();
    await page.waitForURL(/\/admision\/nueva$/);
    await page.getByLabel("Familia").fill("Quiroga");
    await page.getByLabel(/Nombre del niño/).fill("Leo");
    await page.getByLabel(/Grado/).selectOption("global_primary:2");
    await page.getByLabel("Día de la visita").fill("2027-05-27");
    await page.getByLabel("Hora").fill("08:00");
    const send = page.getByRole("button", { name: "Preparar la invitación" });
    await send.click();
    await page.getByText("Elija una hora que todavía no pasó.").waitFor();
    assert.equal(await page.getByLabel(/Grado/).inputValue(), "global_primary:2");
    await page.getByLabel("Hora").fill("15:00");
    await send.click();
    await page.waitForURL(/\/admision\/[0-9a-f-]{36}$/);
    file = page.url();
    const message = await page.locator("[data-send] p").first().innerText();
    assert.doesNotMatch(message, /Leo/);
    link = new URL(message.match(/https?:\S+/)[0]).pathname;
  },
);

await step("the link's first page names nobody; the press opens it", async () => {
  const { page } = fam;
  const r = await page.request.get(`${BASE}${link}`);
  const html = await r.text();
  assert.doesNotMatch(html, /Leo|Quiroga/);
  assert.match(html, /noindex/);
  await page.goto(`${BASE}${link}`);
  await page.getByRole("button", { name: "Abrir la invitación" }).click();
  await page.locator('[data-phase="antes"]').waitFor();
  assert.match(await text(fam), /Leo[\s\S]*Familia Quiroga/);
});

await step("the family confirms without authorising, and nothing can be written", async () => {
  const { page } = fam;
  await page.getByLabel(/¿Qué le entusiasma/).fill("Junta piedras y les pone nombre.");
  await page.getByRole("button", { name: "Confirmar la visita" }).click();
  await page.locator("[data-confirmed]").waitFor();
  assert.match(await text(fam), /Junta piedras/);
  await office.page.goto(file);
  assert.match(await text(office), /Junta piedras/);
  await office.page.getByRole("button", { name: "La familia vino" }).click();
  await office.page.locator('main[data-step="sin_momento"]').waitFor();
  assert.equal(await office.page.locator("[data-moment-form]").count(), 0);
});

await step("the family authorises, and the office writes with the page beside it", async () => {
  await fam.page.goto(`${BASE}${link}`);
  const ok = fam.page.getByRole("button", { name: "Autorizar el Momento" });
  await fam.page.getByRole("checkbox").check();
  await ok.click();
  await fam.page.getByText("Estamos escribiendo lo que vimos en Leo.").waitFor();
  const { page } = office;
  await page.reload();
  const form = page.locator("[data-moment-form]");
  await form.getByLabel(/Lo que vio/).fill(SAW);
  await form.getByLabel(/Lo que hay detrás/).fill("Ordena con un criterio propio y lo revisa.");
  await form.getByLabel(/Pregunta para casa/).fill("¿Cuál piedra fue la más difícil de ubicar?");
  assert.match(await page.locator("[data-first-moment]").innerText(), /Leo puso las piedras/);
  await form.getByRole("button", { name: "Enviar a aprobación" }).click();
  await page.locator('main[data-step="por_aprobar"]').waitFor();
  assert.equal(await page.locator("[data-approval]").count(), 0);
});

await step("the family does not see it before somebody else approves it", async () => {
  await fam.page.reload();
  assert.doesNotMatch(await fam.page.content(), /piedras en fila/);
});

await step("leadership returns it with a note, then approves the new words", async () => {
  const { page } = lead;
  await page.goto(`${BASE}/direccion`);
  await page.locator("[data-first-moments]").getByRole("link").click();
  await card(lead, "Leo").click();
  await page.getByText("Devolver con una nota").click();
  await page.getByLabel("Qué falta").fill("Diga dónde pasó.");
  await page.getByRole("button", { name: "Devolver", exact: true }).click();
  await page.locator('main[data-step="por_escribir"]').waitFor();
  await office.page.reload();
  assert.match(await text(office), /Diga dónde pasó/);
  const form = office.page.locator("[data-moment-form]");
  await form.getByLabel(/Lo que vio/).fill(`En el patio, ${SAW}`);
  await form.getByRole("button", { name: "Enviar a aprobación" }).click();
  await office.page.locator('main[data-step="por_aprobar"]').waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Aprobar estas palabras" }).click();
  await page.locator('main[data-step="entregado"]').waitFor();
});

await step("the family opens its first Momento, with one next step", async () => {
  const { page } = fam;
  await page.goto(`${BASE}${link}`);
  assert.doesNotMatch(await page.content(), /piedras en fila/);
  await page.getByRole("button", { name: "Abrir la invitación" }).click();
  await page.locator('[data-phase="momento"]').waitFor();
  assert.match(await text(fam), /En el patio, Leo puso las piedras/);
  assert.match(
    await page.getByRole("link", { name: "Escribir a admisión" }).getAttribute("href"),
    /wa\.me/,
  );
});

await step("the family deletes everything, for the team too", async () => {
  const { page } = fam;
  await page.getByText("Borrar todo lo que guardamos").click();
  await page.getByRole("button", { name: "Borrar ahora" }).click();
  await page.waitForURL(/\/invitacion\/borrada$/);
  assert.match(await text(fam), /Ya no guardamos nada/);
  await page.goto(`${BASE}${link}`);
  assert.match(await text(fam), /ya no abre/);
  await office.page.goto(`${BASE}/admision`);
  assert.equal(await card(office, "Leo").count(), 0);
});

await step("no page errors", async () => assert.deepEqual(errors, []));
await browser.close();
finish();
