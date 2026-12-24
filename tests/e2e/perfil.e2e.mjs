// The student's profile (docs/SIEWEB_REGISTER.md, SW-09, SW-10, SW-12 to SW-15) as people use
// it: a family says whom to call, the teacher sees it at once, the office accepts or returns
// it, and each person reads only their part.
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
const tutor = await persona(browser, "Prof. Lucía M.", { at, viewport: DESKTOP });
const sala = await persona(browser, "Miss Carla V.", { at, viewport: PHONE });
const coord = await persona(browser, "Prof. Rosa C.", { at, viewport: DESKTOP });
const psi = await persona(browser, "Ps. Mariela G.", { at, viewport: DESKTOP });
const office = await persona(browser, "Karen L.", { at, viewport: DESKTOP });
const fam = await persona(browser, "Rosa Torres", { at, viewport: PHONE });
for (const p of [tutor, sala, coord, psi, office, fam]) watchErrors(p.page, errors);
const text = (p) => p.page.locator("main").innerText();
const files = {};

await step("Inicio says what is missing and opens the child's file", async () => {
  const { page } = fam;
  await page.goto(`${BASE}/`);
  const line = page.locator('[data-line="ficha"]');
  assert.match(await line.innerText(), /Thiago[\s\S]*a quién llamar/i);
  await line.getByRole("link").click();
  await page.waitForURL(/\/ficha\/[0-9a-f-]+$/);
  files.thiago = new URL(page.url()).pathname;
  assert.equal(
    await page.locator('[data-family-part="emergencia"]').getAttribute("data-state"),
    "falta",
  );
  // The other home and who pays are not hers to read, and the page does not hint at them.
  assert.doesNotMatch(await text(fam), /Quién paga/);
});

await step("a wrong number is refused and what was typed stays", async () => {
  const { page } = fam;
  await page.getByRole("link", { name: "Completar: A quién llamar" }).click();
  await page.waitForURL(/\/emergencia$/);
  const first = page.getByRole("group", { name: "Primero" });
  await first.getByLabel("Nombre").fill("Rosa Torres Mamani");
  await first.getByLabel("Quién es").fill("madre");
  await first.getByLabel("Celular").fill("12345");
  // Only Thiago: his siblings already have theirs.
  for (const box of await page.getByRole("checkbox").all()) await box.uncheck();
  await page.getByRole("button", { name: "Enviar a la oficina" }).click();
  await page.getByText("nueve cifras").waitFor();
  assert.equal(await first.getByLabel("Nombre").inputValue(), "Rosa Torres Mamani");
  assert.equal(await page.getByRole("checkbox").first().isChecked(), false);
  await first.getByLabel("Celular").fill("900 000 101");
  await page.getByRole("button", { name: "Enviar a la oficina" }).click();
  await page.waitForURL(/\/ficha\/[0-9a-f-]+#emergencia$/);
  await page.locator('[data-family-part="emergencia"][data-state="por_aceptar"]').waitFor();
});

await step("the teacher can call at once, and reads nothing else of the file", async () => {
  const { page } = sala;
  await page.goto(`${BASE}/perfil`);
  await page
    .locator("[data-class]")
    .getByRole("link", { name: /Thiago/ })
    .click();
  await page.waitForURL(/\/perfil\/[0-9a-f-]+$/);
  await page.getByRole("link", { name: "Llamar a Rosa Torres Mamani: 900 000 101" }).waitFor();
  const words = await text(sala);
  assert.match(words, /la oficina todavía no lo revisa/);
  assert.doesNotMatch(words, /Calle|DNI|Administración|Quién paga/);
});

await step("the office accepts it, and returns another with a note the family reads", async () => {
  const { page } = office;
  await page.goto(`${BASE}/admin/datos`);
  const mine = page.locator("[data-proposal]", { hasText: "Thiago" });
  await mine.getByRole("button", { name: /^Aceptar/ }).click();
  await mine.waitFor({ state: "detached" });
  await fam.page.reload();
  await fam.page.locator('[data-family-part="emergencia"][data-state="al_dia"]').waitFor();

  // The home of the three siblings is one decision.
  const { page: f } = fam;
  await f.getByRole("link", { name: "Corregir: Su casa" }).click();
  await f.waitForURL(/\/hogar$/);
  await f.getByLabel("Dirección").fill("Calle de Prueba 10");
  await f.getByRole("button", { name: "Enviar a la oficina" }).click();
  await f.waitForURL(/#hogar$/);
  await page.reload();
  const home = page.locator("[data-proposal]", { hasText: "Calle de Prueba 10" });
  assert.match(await home.innerText(), /Valentina[\s\S]*Los Ejemplos 123/);
  assert.match(await home.innerText(), /Mateo/);
  await home.getByText("Devolver a la familia").click();
  await home.getByRole("button", { name: "Devolver con esta nota" }).click();
  await home.getByText("Escriba a la familia").waitFor();
  await home.getByLabel("Qué hay que corregir").fill("Falta la ciudad.");
  await home.getByRole("button", { name: "Devolver con esta nota" }).click();
  await home.waitFor({ state: "detached" });
  await f.reload();
  const card = f.locator('[data-family-part="hogar"]');
  assert.match(await card.innerText(), /La oficina escribió: Falta la ciudad\.[\s\S]*Los Ejemplos/);
  await card.getByRole("button", { name: "Su casa: sigue igual" }).click();
  await f.locator('[data-family-part="hogar"][data-state="al_dia"]').waitFor();
});

await step("a course opens into its results and its portfolio", async () => {
  const { page } = tutor;
  await page.goto(`${BASE}/perfil`);
  await page
    .locator("[data-class]")
    .getByRole("link", { name: /Valentina/ })
    .click();
  await page.waitForURL(/\/perfil\/[0-9a-f-]+$/);
  files.valentina = new URL(page.url()).pathname;
  const row = page.locator("[data-course]").first();
  await row.locator("summary").click();
  await row.getByRole("heading", { name: "Su portafolio" }).waitFor();
  assert.doesNotMatch(await text(tutor), /%|promedio/i);
  await page.getByRole("link", { name: "Escribir a su familia" }).click();
  await page.waitForURL(/mensajes\/nuevo\?familia=/);
  assert.match(
    await page
      .locator("select option:checked, input:checked")
      .first()
      .evaluate((e) =>
        e.tagName === "OPTION" ? e.textContent : (e.closest("label")?.textContent ?? ""),
      ),
    /Valentina/,
  );
});

await step("each person opens only what is theirs", async () => {
  await coord.page.goto(`${BASE}${files.valentina}`);
  const seen = await text(coord);
  assert.match(seen, /A quién llamar/);
  assert.doesNotMatch(seen, /Resultados|DNI|Calle|Administración/);
  await sala.page.goto(`${BASE}${files.valentina}`);
  await sala.page.getByRole("heading", { level: 1 }).waitFor();
  assert.doesNotMatch(await sala.page.locator("body").innerText(), /Valentina|Rosa Torres/);
  await psi.page.goto(`${BASE}${files.valentina}`);
  await psi.page.getByRole("heading", { level: 1 }).waitFor();
  assert.doesNotMatch(await psi.page.locator("body").innerText(), /Valentina|00000101/);
  await fam.page.goto(`${BASE}${files.valentina}`);
  await fam.page.waitForURL((u) => !u.pathname.startsWith("/perfil"));
  await office.page.goto(`${BASE}${files.valentina}`);
  const admin = await office.page.locator('[data-block="administracion"]').innerText();
  assert.match(admin, /DNI[\s\S]*Los Ejemplos 123[\s\S]*Jorge Quispe/);
  assert.doesNotMatch(await text(office), /Resultados/);
  await office.page.goto(`${BASE}${files.valentina}/identidad`);
  assert.equal(await office.page.getByLabel("Número").inputValue(), "00000101");
  await tutor.page.goto(`${BASE}${files.valentina}/identidad`);
  await tutor.page.getByRole("heading", { level: 1 }).waitFor();
  assert.doesNotMatch(await tutor.page.locator("body").innerText(), /Valentina|00000101/);
});

await step("no console errors", async () => {
  assert.deepEqual(
    errors.filter((e) => !/404|403/.test(e)),
    [],
  );
});

await browser.close();
finish();
