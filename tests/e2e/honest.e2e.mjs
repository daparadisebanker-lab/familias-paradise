// Honest by Paradise end to end (docs/HONEST.md), in a real browser against the real app in
// demo mode, Thursday 27 May 10:00 a. m. (DEMO_NOW):
//
//   1. Rosa orders Friday's lunch and snack for Mateo; a dish with Valentina's allergen
//      cannot be chosen; a rejected payment changes nothing, an approved one confirms both.
//   2. The kitchen (marco) sees today's portions and labels, without prices or payments.
//   3. Distribution (elena) finds an order by its number and hands it over.
//   4. The manager (paola) plans and publishes a menu, and registers a payment.
//   5. The office (karen) confirms a declared restriction.
//   Also: each person gets a 404 outside their area; every page holds at 320 px.
//
// Run by `pnpm test:e2e` (tests/e2e/run.mjs). Fictional seed only.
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
  SHOTS,
  step,
  watchErrors,
} from "./lib.mjs";

const browser = await chromium.launch();
const errors = [];
await resetDemo(browser);

const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};
const noOverflow = async (page) => {
  const size = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 700 });
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  await page.setViewportSize(size);
  assert.ok(over <= 0, `${page.url()} is ${over} px too wide at 320 px`);
};
const go = async (page, path) => {
  const r = await page.goto(`${BASE}${path}`);
  assert.equal(r.status(), 200, `${path} answered ${r.status()}`);
  await page.waitForLoadState("networkidle");
};
const check = (page, name) => page.getByRole("checkbox", { name });

const scale = SHOTS ? { deviceScaleFactor: 2 } : {};
const family = await persona(browser, "Rosa", { viewport: PHONE, ...scale });
watchErrors(family.page, errors);
let mateo;

await step("Inicio leads to the children's food", async () => {
  await family.page.locator("[data-lunch-link]").click();
  await family.page.waitForURL(/\/almuerzos\/[0-9a-f-]{36}$/);
  await family.page.getByRole("link", { name: "Valentina" }).click();
  await family.page.getByRole("heading", { name: "La comida de Valentina" }).waitFor();
  await family.page.getByText("Evitamos: sésamo.").waitFor();
  await shot(family.page, "familia-1-inicio");
  await noOverflow(family.page);
});

await step("a dish with the child's allergen cannot be chosen", async () => {
  await family.page.locator('[data-day="2027-05-28"]').click();
  await family.page.getByRole("heading", { name: "Viernes 28 de mayo" }).waitFor();
  assert.ok(await check(family.page, /Hummus/).isDisabled());
  await family.page.getByText("Contiene sésamo").waitFor();
  await noOverflow(family.page);
});

await step("Mateo's lunch and snack are chosen and kept", async () => {
  const { page } = family;
  await go(page, "/almuerzos");
  await page.getByRole("link", { name: "Mateo" }).click();
  await page.getByRole("heading", { name: "La comida de Mateo" }).waitFor();
  mateo = new URL(page.url()).pathname;
  await go(page, `${mateo}/2027-05-28`);
  await check(page, /^Quinua/).check();
  await page.getByRole("button", { name: "Elija una proteína" }).waitFor();
  await check(page, /^Pollo a la plancha/).check();
  await check(page, /^Brócoli/).check();
  await check(page, /^Ensalada de tomate y pepino/).check();
  await check(page, /^Limonada/).check();
  await check(page, /^Yogur con frutas/).check();
  await shot(page, "familia-2-menu");
  await page.getByRole("button", { name: /Guardar pedido · S\/\s20\.00/ }).click();
  await page.waitForURL(/#pagar$/);
  await page.getByRole("button", { name: /Pagar S\/\s20\.00/ }).waitFor();
  await shot(page, "familia-3-por-pagar");
  await noOverflow(page);
});

const startPay = async () => {
  await go(family.page, mateo);
  await family.page.getByRole("button", { name: /^Pagar/ }).click();
  await family.page.waitForURL(/\/almuerzos\/pago\//);
};
await step("a rejected payment changes nothing; an approved one confirms both orders", async () => {
  const { page } = family;
  await startPay();
  await page.getByRole("button", { name: "Simular pago aprobado" }).waitFor();
  await shot(page, "familia-4-pago");
  await page.getByRole("button", { name: "Simular pago rechazado" }).click();
  await page.getByRole("heading", { name: "El pago no se realizó." }).waitFor();
  await startPay();
  await page.getByRole("button", { name: "Simular pago aprobado" }).click();
  await page.getByRole("heading", { name: "Su pago está confirmado." }).waitFor();
  await noOverflow(page);
  await go(page, mateo);
  await page.getByText("Almuerzo: confirmado").waitFor();
  await page.getByText("Refrigerio: confirmado").waitFor();
  assert.equal(await page.getByRole("button", { name: /^Pagar/ }).count(), 0);
});

await step("a paid snack is cancelled and its money is owed back", async () => {
  const { page } = family;
  await go(page, `${mateo}/2027-05-28`);
  await shot(page, "familia-5-pedido");
  await page.getByRole("button", { name: "Cancelar este refrigerio" }).click();
  await check(page, /^Yogur con frutas/).waitFor();
  await go(page, mateo);
  await page.getByRole("heading", { name: "Por devolver" }).waitFor();
});

await step("a declared allergy protects at once, and a refusal keeps the marks", async () => {
  const { page } = family;
  await go(page, `${mateo}/restricciones`);
  await check(page, "Leche").check();
  await noOverflow(page);
  // Without the browser's own check, the server's refusal must not clear the boxes.
  await page.evaluate(() =>
    document.querySelectorAll("form").forEach((f) => (f.noValidate = true)),
  );
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.locator('main [role="alert"]').waitFor();
  assert.ok(await check(page, "Leche").isChecked(), "the mark was lost");
  await check(page, /Autorizo al colegio/).check();
  await shot(page, "familia-6-restricciones");
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.waitForURL((u) => u.pathname === mateo);
  await page.getByText("Evitamos: leche.").waitFor();
  await go(page, `${mateo}/2027-06-01`);
  assert.ok(await check(page, /Yogur con frutas/).isDisabled());
});

const kitchen = await persona(browser, "Marco A.", { viewport: DESKTOP, ...scale });
watchErrors(kitchen.page, errors);
let number;
await step("the kitchen reads today's portions, ingredients and labels", async () => {
  const { page } = kitchen;
  await go(page, "/honest?dia=2027-05-27&turno=almuerzo");
  assert.ok((await page.locator("[data-dishes] li").count()) > 10);
  assert.ok((await page.locator("[data-ingredients] li").count()) > 10);
  await shot(page, "cocina-1-produccion");
  await noOverflow(page);
  await page
    .getByRole("button", { name: /como preparados/ })
    .first()
    .click();
  await page.getByText(/^Pedidos preparados: \d+\.$/).waitFor();
  await go(page, "/honest/etiquetas?dia=2027-05-27&turno=almuerzo");
  const label = page.locator("[data-label]").first();
  assert.match(await label.innerText(), /\p{Lu}\.\n/u);
  await shot(page, "cocina-2-etiquetas");
  await noOverflow(page);
  for (const path of ["/honest/pagos", "/honest/menus", "/honest/entrega", "/admin", "/docente"])
    assert.equal((await fetchAs(page, path)).status, 404, path);
});

const counter = await persona(browser, "Elena S.", { viewport: PHONE, ...scale });
watchErrors(counter.page, errors);
await step("distribution finds an order by its number and hands it over", async () => {
  const { page } = counter;
  await go(page, "/honest/entrega?dia=2027-05-27&turno=almuerzo");
  assert.ok(!/Evita:|alergen/i.test(await page.locator("main").innerText()), "health data shown");
  await shot(page, "entrega-1-lista");
  await noOverflow(page);
  number = (await page.locator("main .tabular-nums.text-16").first().innerText()).trim();
  await page.getByLabel("Número, nombre o sección").fill(number);
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByRole("region", { name: `Pedido ${number}` }).waitFor();
  await shot(page, "entrega-2-pedido");
  await page.getByRole("button", { name: "Entregar", exact: true }).click();
  await page.getByText("Pedidos entregados: 1.").waitFor();
  assert.equal((await fetchAs(page, "/honest")).status, 404);
});

const manager = await persona(browser, "Paola P.", { viewport: DESKTOP, ...scale });
watchErrors(manager.page, errors);
await step("the manager publishes a menu and the family sees it", async () => {
  const { page } = manager;
  await go(page, "/honest/menus");
  await shot(page, "admin-1-menus");
  await noOverflow(page);
  await page.getByRole("button", { name: "Crear menú" }).click();
  await page.getByRole("heading", { name: /Menú del jue\s3\sjun/ }).waitFor();
  await shot(page, "admin-2-menu");
  await noOverflow(page);
  // A draft: the family is told there is no such page, and reads nothing of the menu.
  const draft = await fetchAs(family.page, `${mateo}/2027-06-03`);
  assert.ok(!draft.body.includes("Arroz con cúrcuma"));
  await page.getByRole("button", { name: "Publicar para las familias" }).click();
  await page.getByText("Menú publicado. Las familias ya pueden pedir.").waitFor();
  await go(family.page, `${mateo}/2027-06-03`);
  await check(family.page, /^Arroz con cúrcuma/).waitFor();
});
await step("the manager registers a payment: a wrong amount is refused", async () => {
  const { page } = manager;
  await go(page, "/honest/pagos");
  await shot(page, "admin-3-pagos");
  await noOverflow(page);
  const form = page.locator('form:has(input[name="pago"])').first();
  await form.getByLabel("Monto recibido (S/)").fill("1");
  await form.getByLabel("N.º de operación").fill("CAJA-77");
  await form.getByRole("button").click();
  await page.getByText("El monto no coincide con el del pago.").waitFor();
  const again = page.locator('form:has(input[name="pago"])').first();
  const amount = await page
    .getByText(/^S\/\s\d+\.\d\d$/)
    .first()
    .innerText();
  await again.getByLabel("Monto recibido (S/)").fill(amount.replace(/^S\/\s/, ""));
  await again.getByLabel("N.º de operación").fill("CAJA-77");
  await again.getByRole("button").click();
  await page.getByText("Pago registrado.").waitFor();
});
await step("an order in conflict is apart; the manager changes the dish", async () => {
  const { page } = manager;
  // Mateo avoids milk since the step before; now an ingredient of his paid lunch turns out
  // to carry it.
  await go(page, "/honest/productos");
  await shot(page, "admin-4-productos");
  await noOverflow(page);
  const item = page.locator("#ingredientes details", { hasText: "Quinua" }).first();
  await item.locator("summary").click();
  await item.getByLabel("Leche").check();
  await item.getByRole("button").click();
  await page.getByText("Ingrediente guardado.").waitFor();
  await go(page, "/honest?dia=2027-05-28&turno=almuerzo");
  const held = page.getByRole("region", { name: "Detenidos por alérgenos" });
  await held.getByText("Mateo").waitFor();
  await shot(page, "admin-5-detenido");
  await held.getByRole("link").first().click();
  await page.getByText("Un plato de este pedido lo contiene").waitFor();
  await shot(page, "admin-6-pedido");
  await noOverflow(page);
  const line = page.locator("form", { has: page.getByRole("button", { name: "Cambiar Quinua" }) });
  await line.getByLabel("Motivo").fill("Contiene leche");
  await line.getByRole("button").click();
  await page.getByText("Plato cambiado.").waitFor();
  await go(page, "/honest?dia=2027-05-28&turno=almuerzo");
  assert.equal(await page.getByRole("region", { name: "Detenidos por alérgenos" }).count(), 0);
  await go(page, "/honest/productos");
  await page.getByRole("link", { name: /^Hummus/ }).click();
  await page.getByRole("button", { name: "Guardar como nueva versión" }).waitFor();
  await shot(page, "admin-7-receta");
  await noOverflow(page);
});

await step("a dish in development gets its last steps and enters the menu", async () => {
  const { page } = manager;
  await go(page, "/honest/productos");
  await page.getByRole("link", { name: /^Hamburguesas caseras de lentejas/ }).click();
  await page.getByText("Todavía no puede estar en un menú.").waitFor();
  await shot(page, "admin-8-camino");
  await page.getByRole("button", { name: /^Registrar paso 6/ }).click();
  await page.getByText("Receta aprobada. Ya puede estar en un menú.").waitFor();
  await go(page, "/honest/platos-de-autor");
  await page.locator("summary", { hasText: "Plato andino" }).click();
  await shot(page, "admin-9-autor");
  await noOverflow(page);
  await page.getByRole("button", { name: "Guardar Plato andino" }).click();
  await page.getByText("Plato de autor guardado.").waitFor();
});

await step("a family orders several days at once, and a signature dish on one", async () => {
  const { page } = family;
  await go(page, mateo);
  await page.getByRole("link", { name: "Thiago" }).click();
  await page.getByRole("heading", { name: "La comida de Thiago" }).waitFor();
  const thiago = new URL(page.url()).pathname;
  await go(page, `${thiago}/2027-05-28`);
  await page.getByRole("button", { name: /^Plato de la costa/ }).click();
  await page.getByRole("button", { name: /Guardar pedido · S\/\s14\.00/ }).waitFor();
  assert.ok(await check(page, /^Pescado al limón/).isChecked());
  await shot(page, "familia-6-autor");
  await noOverflow(page);
  await go(page, thiago);
  await page.getByRole("link", { name: "Pedir varios días a la vez" }).click();
  const days = page.locator("[data-week-day]");
  await days.first().waitFor();
  assert.ok((await days.count()) >= 4);
  await days
    .nth(0)
    .getByRole("radio", { name: /^Plato Honest/ })
    .check();
  await days
    .nth(1)
    .getByRole("radio", { name: /^Plato andino/ })
    .check();
  await days
    .nth(1)
    .getByRole("radio", { name: /^Wrap de verduras/ })
    .check();
  await shot(page, "familia-7-semana");
  await noOverflow(page);
  await page.getByRole("button", { name: /Guardar pedidos · S\/\s34\.00/ }).click();
  await page.getByRole("button", { name: /Pagar S\/\s34\.00/ }).waitFor();
});

const office = await persona(browser, "Karen L.", { viewport: DESKTOP, ...scale });
watchErrors(office.page, errors);
await step("the office confirms a declaration", async () => {
  const { page } = office;
  await go(page, "/admin/restricciones");
  await shot(page, "oficina-1-restricciones");
  await noOverflow(page);
  await page.getByRole("button", { name: /^Confirmar la de Mateo/ }).click();
  await page.getByText("Restricción confirmada.").waitFor();
  assert.equal((await fetchAs(page, "/honest")).status, 404);
  await go(family.page, mateo);
  assert.equal(await family.page.getByText("espera la confirmación").count(), 0);
});

await step("another family gets a 404; nobody signed out gets in", async () => {
  const other = await persona(browser, "Carmen Paredes");
  assert.equal((await fetchAs(other.page, mateo)).status, 404);
  assert.equal((await fetchAs(other.page, "/honest")).status, 307);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  for (const path of [mateo, "/honest", "/honest/pagos"])
    assert.equal((await fetchAs(page, path)).status, 307, path);
});

await step("the entry page's tour opens the four places of a meal", async () => {
  const ctx = await browser.newContext({ viewport: PHONE });
  const page = await ctx.newPage();
  for (const [action, path] of [
    ["Entrar como familia", /\/almuerzos\/[0-9a-f-]{36}$/],
    ["Entrar como cocina", /\/honest$/],
    ["Entrar como entrega", /\/honest\/entrega$/],
    ["Entrar como administración", /\/honest\/menus$/],
  ]) {
    await page.goto(`${BASE}/dev`);
    await page.getByRole("button", { name: action }).click();
    await page.waitForURL(path);
  }
  await page.goto(`${BASE}/dev`);
  await shot(page, "demo-entrada");
  await ctx.close();
});

await step("no page errors", async () => assert.deepEqual(errors, []));
await browser.close();
finish();
