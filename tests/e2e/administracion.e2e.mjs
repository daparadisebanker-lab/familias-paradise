// The administration modules (docs/SIEWEB_REGISTER.md, batch 1) as people use them, each
// step checking that what one person records reaches the others: a family's message reaches
// the tutor, an internal note never reaches the family, an announcement waits for leadership
// and then opens over Inicio, and a timetable with a clash cannot be published.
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
  SHOTS,
  step,
  watchErrors,
} from "./lib.mjs";

const browser = await chromium.launch();
await resetDemo(browser);
const errors = [];
const shot = (page, name) =>
  SHOTS ? page.screenshot({ path: `${SHOTS}/adm-${name}.png`, fullPage: true }) : null;
const text = (page) => page.locator("main").innerText();
const NOTE = "Conviene mirar cómo entra el lunes.";

const at = "Jueves 10:00";
const [fam, tutor, psi, coord, boss] = [
  await persona(browser, "Rosa Torres", { at, viewport: PHONE }),
  await persona(browser, "Prof. Lucía M.", { at, viewport: DESKTOP }),
  await persona(browser, "Ps. Mariela G.", { at, viewport: DESKTOP }),
  await persona(browser, "Prof. Rosa C.", { at, viewport: DESKTOP }),
  await persona(browser, "Prof. Teresa N.", { at, viewport: DESKTOP }),
];
for (const p of [fam, tutor, psi, coord, boss]) watchErrors(p.page, errors);

await step(
  "Inicio's «Hoy» opens what waits, each child's timetable and the next date",
  async () => {
    await fam.page.goto(`${BASE}/`);
    const today = fam.page.locator("[data-today]");
    assert.equal(await today.locator("[data-line=horario]").count(), 3);
    assert.equal(await today.locator("[data-line=mensaje]").count(), 1);
    assert.equal(await today.locator("[data-line=fecha]").count(), 1);
    await today.locator("[data-line=horario] a").first().click();
    await fam.page.waitForURL(/\/horario\?hijo=/);
    assert.match(await text(fam.page), /Jueves · hoy/);
  },
);

let family;
await step("a family writes; the tutor's open list shows it without a reload", async () => {
  await tutor.page.goto(`${BASE}/docente/mensajes`);
  await tutor.page.evaluate(() => (window.__same = true));
  await fam.page.goto(`${BASE}/comunicacion/nueva`);
  await fam.page.getByLabel("Sobre").selectOption({ label: "Valentina" });
  await fam.page.locator("label", { hasText: "Bienestar" }).click();
  await fam.page.getByLabel("Asunto").fill("La mochila pesa mucho");
  await fam.page
    .getByLabel("Mensaje", { exact: true })
    .fill("¿Puede dejar algunos libros en el aula?");
  await fam.page.getByRole("button", { name: "Enviar" }).click();
  await fam.page.waitForURL(/\/comunicacion\/[0-9a-f-]{36}$/);
  family = fam.page.url();
  assert.match(await text(fam.page), /El colegio le responde antes del/i);
  await tutor.page
    .getByRole("link", { name: /La mochila pesa mucho/ })
    .waitFor({ timeout: 15_000 });
  assert.equal(await tutor.page.evaluate(() => window.__same), true, "no reload");
});

await step("the tutor answers and invites psychology: the family reads both", async () => {
  await tutor.page.getByRole("link", { name: /La mochila pesa mucho/ }).click();
  await tutor.page.waitForURL(/\/docente\/mensajes\/[0-9a-f-]{36}$/);
  const reply = tutor.page.locator("[data-composer=familia]");
  await reply.locator("textarea").fill("Sí, puede dejar tres libros en su casillero.");
  await reply.getByRole("button").click();
  await tutor.page.locator("[data-message=colegio]").waitFor();
  assert.equal(await reply.locator("textarea").inputValue(), "", "an accepted text leaves");
  await tutor.page.getByText("Invitar a alguien").click();
  const invite = tutor.page.locator("[data-composer=invitar]");
  await invite.getByLabel("A quién").selectOption({ label: "Ps. Mariela G. · Psicología" });
  await invite.locator("textarea").fill(NOTE);
  await invite.getByRole("button").click();
  await tutor.page.locator("[data-note]").waitFor();
  await shot(tutor.page, "caso");
  await fam.page.getByText("Sí, puede dejar tres libros").waitFor({ timeout: 15_000 });
  await fam.page
    .locator("[data-people]", { hasText: "Ps. Mariela G." })
    .waitFor({ timeout: 15_000 });
});

await step("the note is nowhere in what the family receives, page or data", async () => {
  const r = await fam.page.request.get(family);
  const html = await r.text();
  assert.match(html, /tres libros/);
  assert.ok(!html.includes(NOTE), "the note is not in the family's HTML");
  assert.ok(!/revisión|Notas internas/i.test(await text(fam.page)));
  const rsc = await (await fam.page.request.get(family, { headers: { RSC: "1" } })).text();
  assert.ok(!rsc.includes(NOTE), "nor in the page's data");
});

await step(
  "psychology sees the review asked, reads only from the invitation, and answers",
  async () => {
    await psi.page.goto(`${BASE}/docente/mensajes`);
    await psi.page.getByRole("link", { name: /La mochila pesa mucho/ }).click();
    await psi.page.locator("[data-review]").waitFor();
    assert.ok(!(await text(psi.page)).includes("¿Puede dejar algunos libros"), "earlier messages");
    const answer = psi.page.locator("[data-composer=revision]");
    await answer.locator("textarea").fill("De acuerdo, la observo el lunes.");
    await answer.getByRole("button").click();
    await tutor.page.getByText("De acuerdo, la observo el lunes.").waitFor({ timeout: 15_000 });
  },
);

await step("a conversation is not reachable by who is not in it", async () => {
  // The area's loading state streams first, so the status says nothing: the page must.
  await coord.page.goto(`${BASE}/docente/mensajes/${family.split("/").pop()}`);
  await coord.page.getByText("Esta página no existe o no es para su cuenta.").waitFor();
  assert.ok(!(await coord.page.content()).includes("La mochila pesa mucho"));
});

await step("an announcement waits for leadership, then opens once over Inicio", async () => {
  await fam.page.goto(`${BASE}/`);
  assert.equal(await fam.page.locator("dialog[data-announcement]").count(), 0);
  await boss.page.goto(`${BASE}/direccion/comunicados`);
  await shot(boss.page, "comunicados");
  await boss.page
    .locator("[data-approval]")
    .first()
    .getByRole("button", { name: /Aprobar/ })
    .click();
  await boss.page.locator("[data-approval]").waitFor({ state: "detached" });
  const dialog = fam.page.locator("dialog[data-announcement][open]");
  await dialog.waitFor({ timeout: 15_000 });
  await fam.page.waitForTimeout(900);
  if (SHOTS) await fam.page.screenshot({ path: `${SHOTS}/adm-popup.png` });
  await dialog.getByRole("button", { name: "Entendido" }).click();
  await dialog.waitFor({ state: "detached" });
  await eventually(
    async () => {
      await fam.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      return (await fam.page.locator("dialog[data-announcement]").count()) === 0;
    },
    { timeout: 10_000, what: "the pop-up to stay closed" },
  );
  await fam.page.goto(`${BASE}/comunicacion`);
  assert.equal(await fam.page.locator("[data-announcements] > li").count(), 2);
});

await step(
  "a clash is marked and refused; without it the new timetable reaches the family",
  async () => {
    const c = coord.page;
    await c.goto(`${BASE}/docente/horario`);
    await c.locator("[data-timetable-sections] a", { hasText: "4.º B" }).click();
    await c.getByRole("button", { name: "Preparar un cambio" }).click();
    await c.waitForURL(/editar=1/);
    // Tuesday's third hour: Prof. Andrés T. teaches in 3.º A then.
    const cell = c.locator('table [data-cell="2-3"]');
    const edit = async (fill) => {
      await cell.click();
      const form = c.locator("[data-block-form]");
      await form.waitFor();
      await fill(form);
      await form.getByRole("button", { name: "Guardar esta hora" }).click();
      await form.waitFor({ state: "detached" });
    };
    await edit(async (f) => {
      await f.getByLabel("Curso").selectOption({ label: "Inglés" });
      await f.getByLabel("Docente").selectOption({ label: "Prof. Andrés T." });
    });
    await c.locator("[data-clashes]").waitFor();
    await shot(c, "horario-cruce");
    await c.getByRole("button", { name: "Publicar el horario" }).click();
    await c.getByText("Hay cruces. Resuélvalos antes de publicar.").waitFor();
    await edit(async (f) => {
      await f.getByLabel("Curso").selectOption({ label: "Matemática" });
      await f.getByLabel("Docente").selectOption({ label: "Prof. Lucía M." });
      await f.getByLabel(/^Ambiente/).fill("Sala de prueba");
    });
    await c.locator("[data-clashes]").waitFor({ state: "detached" });
    // The family is on the published timetable: the draft is not there.
    await fam.page.goto(`${BASE}/horario`);
    await fam.page.getByRole("link", { name: "Valentina" }).click();
    await fam.page.getByRole("heading", { name: "La semana de Valentina" }).waitFor();
    assert.ok(!(await text(fam.page)).includes("Sala de prueba"));
    await c.getByRole("button", { name: "Publicar el horario" }).click();
    await fam.page.getByText("Sala de prueba").locator("visible=true").waitFor({ timeout: 15_000 });
  },
);

await step(
  "the agenda keeps what happened, and names the days with more than one thing",
  async () => {
    await tutor.page.goto(`${BASE}/docente/agenda`);
    assert.equal(
      (await tutor.page.locator("[data-same-day] li time, [data-same-day] > ul > li").count()) > 0,
      true,
    );
    assert.ok((await tutor.page.locator("[data-entry]").count()) >= 4);
    await fam.page.goto(`${BASE}/calendario`);
    assert.ok((await fam.page.locator('[data-entry] a[href^="/ventana/"]').count()) > 5);
  },
);

await step("the rail folds, stays folded, and keeps its names for a screen reader", async () => {
  const p = tutor.page;
  await p.goto(`${BASE}/docente`);
  const width = () =>
    p
      .locator("[data-folded], nav")
      .first()
      .evaluate((e) => e.getBoundingClientRect().width);
  const before = await width();
  await p.getByRole("button", { name: /menú/i }).first().click();
  await p.locator("[data-folded]").first().waitFor();
  await p.reload();
  await p.mouse.move(900, 500);
  await p.locator("[data-folded]").first().waitFor();
  await eventually(async () => (await width()) < before, { timeout: 5000, what: "a narrow rail" });
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/adm-riel.png` });
  await p.getByRole("link", { name: "Asistencia", exact: true }).first().waitFor();
});

await step("the two doors lead to their own sign-in, and the browser remembers", async () => {
  const ctx = await browser.newContext({ viewport: DESKTOP });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/entrar`);
  // The logo alone tells the two apart: white on night, night on white. No photos.
  assert.deepEqual(
    await page.locator("[data-logo-panel]").evaluateAll((e) => e.map((x) => x.dataset.logoPanel)),
    ["night", "paper"],
  );
  assert.equal(await page.locator("figure[data-school-photo]").count(), 0);
  await shot(page, "entrar");
  await page.goto(`${BASE}/entrar/familias`);
  await page.getByRole("textbox").first().waitFor();
  await shot(page, "entrar-familias");
  await page.goto(`${BASE}/entrar/colegio`);
  await page.getByRole("textbox").first().waitFor();
  await shot(page, "entrar-colegio");
  await ctx.close();
});

await step("no uncaught errors in the browser", async () => assert.deepEqual(errors, []));
await browser.close();
finish();
