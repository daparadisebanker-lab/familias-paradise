// The syllabus (docs/SIEWEB_REGISTER.md, SW-08) and the two team homes as people use them:
// a pasted text becomes a draft, waits for coordination, comes back with a note, is published
// and only then reaches the family; and nobody but Psychology opens a case.
import {
  assert,
  BASE,
  chromium,
  DESKTOP,
  eventually,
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
const coord = await persona(browser, "Prof. Rosa C.", { at, viewport: DESKTOP });
const psi = await persona(browser, "Ps. Mariela G.", { at, viewport: DESKTOP });
const boss = await persona(browser, "Prof. Teresa N.", { at, viewport: DESKTOP });
const fam = await persona(browser, "Rosa Torres", { at, viewport: PHONE });
for (const p of [tutor, coord, psi, boss, fam]) watchErrors(p.page, errors);
const text = (p) => p.page.locator("main").innerText();
const COURSE = `${BASE}/silabos/global_primary-4-per`;
const UNIT = "Las rutas del mercado";

const PASTED = `II bimestre
Unidad 1: ${UNIT}
Semanas 1 a 5
Aprendizajes esperados:
- Explica de dónde llega lo que compra
Unidad 2: Quién decide en el barrio
Semanas 6 a 10
Aprendizajes esperados:
- Compara dos formas de decidir
Evaluación:
- Una asamblea del aula`;

await step("a pasted text is sorted while it is typed, and what is missing is marked", async () => {
  const { page } = tutor;
  await page.goto(`${COURSE}/pegar?b=2`);
  await page.getByLabel("El texto de su sílabo").fill(PASTED);
  const result = page.locator("[data-paste-result]");
  await result.getByRole("heading", { name: UNIT }).waitFor();
  assert.match(await result.innerText(), /Falta cómo se evalúa/);
  await page.getByRole("button", { name: "Guardar y corregir" }).click();
  await page.waitForURL(/\/editar\?b=2$/);
});

await step("an incomplete syllabus is refused; a complete one waits for its review", async () => {
  const { page } = tutor;
  await page.getByRole("button", { name: "Enviar a revisión" }).click();
  await page.getByText("Falta completar una unidad").waitFor();
  await page.getByLabel("Cómo se evalúa").first().fill("Un mapa explicado");
  await page.getByRole("button", { name: "Enviar a revisión" }).click();
  await page.waitForURL(/primary-4-per\?b=2$/);
  assert.match(await text(tutor), /En revisión/);
  assert.equal(await page.getByRole("button", { name: /^Publicar/ }).count(), 0);
});

const family = async () => {
  const { page } = fam;
  await page.goto(`${BASE}/`);
  const href = await page
    .locator('a[href*="/espacios/"]', { hasText: "Valentina" })
    .first()
    .getAttribute("href");
  const student = href.match(/[0-9a-f]{8}-[0-9a-f-]{27}/)[0];
  await page.goto(`${BASE}/aprendizajes/${student}`);
  return page.locator("main").textContent();
};

await step("the family reads nothing of a syllabus in review", async () => {
  assert.doesNotMatch(await family(), new RegExp(UNIT));
});

await step("coordination finds it at home and returns it with a note", async () => {
  const { page } = coord;
  await page.goto(`${BASE}/coordinacion`);
  await page
    .locator("[data-queue]")
    .getByRole("link", { name: /Personal Social/ })
    .click();
  await page.waitForURL(/global_primary-4-per/);
  await page.getByRole("button", { name: "Devolver con esta nota" }).click();
  await page.getByRole("alert").filter({ hasText: "Escriba qué falta" }).waitFor();
  await page.getByLabel("Qué falta o qué cambiaría").fill("Añada la salida al mercado.");
  await page.getByRole("button", { name: "Devolver con esta nota" }).click();
  await eventually(async () => /Borrador/.test(await text(coord)), { what: "a draft again" });
});

await step("the tutor reads the note and sends it again; coordination publishes it", async () => {
  await tutor.page.goto(`${COURSE}?b=2`);
  assert.match(await text(tutor), /Añada la salida al mercado/);
  await tutor.page.getByRole("link", { name: "Seguir escribiendo" }).click();
  await tutor.page.waitForURL(/\/editar/);
  await tutor.page.getByLabel("Materiales").first().fill("Salida al mercado");
  await tutor.page.getByRole("button", { name: "Enviar a revisión" }).click();
  await tutor.page.waitForURL(/primary-4-per\?b=2$/);
  await coord.page.goto(`${COURSE}?b=2`);
  await coord.page.getByRole("button", { name: "Publicar el II bimestre" }).click();
  await eventually(async () => /Lo publicó Prof\. Rosa C\./.test(await text(coord)), {
    what: "the published version",
  });
});

await step("the family reads the short version and the teacher's week shows it", async () => {
  const words = await family();
  assert.match(words, new RegExp(UNIT));
  assert.match(words, /Explica de dónde llega lo que compra/);
  assert.doesNotMatch(words, /Un mapa explicado/, "how it is assessed stays with the school");
  await tutor.page.goto(`${BASE}/docente`);
  assert.match(await tutor.page.locator("[data-units-now]").innerText(), new RegExp(UNIT));
});

await step("Psychology opens a case from a referral, writes in it and closes it", async () => {
  const { page } = psi;
  await page.goto(`${BASE}/docente`);
  await page.waitForURL(/\/bienestar$/);
  await page
    .getByRole("button", { name: /^Abrir seguimiento de/ })
    .first()
    .click();
  await page.waitForURL(/\/bienestar\/caso\//);
  await page.getByLabel("Nota privada").fill("Primera conversación, tranquila.");
  await page.getByRole("button", { name: "Guardar la nota" }).click();
  await page.locator("[data-notes]", { hasText: "Primera conversación" }).waitFor();
  await page.getByLabel("Qué hará").fill("Mirar el recreo");
  await page.getByRole("button", { name: "Agregar" }).click();
  await page.locator("[data-pending]", { hasText: "Mirar el recreo" }).waitFor();
  assert.equal(await page.getByRole("button", { name: /^Cerrar el caso/ }).count(), 0);
  await page.getByRole("button", { name: "Marcar hecho: Mirar el recreo" }).click();
  await page.getByRole("button", { name: /^Cerrar el caso/ }).click();
  await eventually(async () => /Caso cerrado/.test(await text(psi)), { what: "a closed case" });
});

await step("nobody else opens Bienestar, not even with the address", async () => {
  const url = psi.page.url();
  for (const p of [tutor, coord, boss, fam]) {
    for (const u of [`${BASE}/bienestar`, url]) {
      await p.page.goto(u);
      const seen = await p.page.locator("body").innerText();
      assert.doesNotMatch(seen, /Primera conversación|Casos que acompaña/, u);
      assert.ok(
        !new URL(p.page.url()).pathname.startsWith("/bienestar") || /No encontrad/i.test(seen),
        u,
      );
    }
  }
});

await step("no page raised an error", () => {
  // The refused address above answers 404 on purpose.
  assert.deepEqual(
    errors.filter((e) => !/404|403/.test(e)),
    [],
  );
});

await browser.close();
finish();
