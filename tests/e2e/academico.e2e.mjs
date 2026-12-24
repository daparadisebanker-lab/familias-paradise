// Aprendizajes end to end (v2 §5 and the change feed §6 reads), in a real browser against the
// real app in demo mode, Thursday of week 13 (DEMO_NOW):
//
//   1. A teacher marks today's attendance (one late arrival) → the family's Aprendizajes
//      page, already open, shows it under «Bienestar» without a reload (change feed).
//   2. A teacher adds an evidence entry → the same page shows it under the subject.
//   3. A teacher adds a notice for 3.º A → GET /api/cambios reports it to that section's
//      family and not to another family; signed out, the feed answers 401.
//   Also: the student reads their own Aprendizajes; another family gets a 404 on the page;
//   the write-to-visible time through the server is measured and printed.
//
// Run by `pnpm test:e2e` (tests/e2e/run.mjs). Fictional seed only.
import {
  assert,
  BASE,
  chromium,
  DESKTOP,
  eventually,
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

const EVIDENCE = "Midió el patio con una cinta métrica y comparó el resultado con sus pasos.";
const latencies = [];

/** The /aprendizajes/<id> of a family's child, found from the stage doors on Inicio. */
async function childPage(page, firstName) {
  await page.goto(`${BASE}/`);
  const hrefs = await page
    .locator("[data-doors] a.fp-door-link")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  for (const id of new Set(hrefs.map((h) => h.split("/")[2].split("?")[0]))) {
    await page.goto(`${BASE}/aprendizajes/${id}`);
    const h1 = await page.locator("h1").textContent();
    if (h1?.includes(firstName)) return `/aprendizajes/${id}`;
  }
  throw new Error(`no Aprendizajes page for ${firstName}`);
}

/** Start a change-feed cursor in the page's session; returns it. */
async function cursorOf(page) {
  return page.evaluate(async () => (await (await fetch("/api/cambios")).json()).cursor);
}
async function changesAfter(page, cursor) {
  return page.evaluate(
    async (c) =>
      (await (await fetch(`/api/cambios?desde=${encodeURIComponent(c)}`)).json()).changes,
    cursor,
  );
}

const family = await persona(browser, "Rosa Torres", { viewport: PHONE });
watchErrors(family.page, errors);
const valentina = await childPage(family.page, "Valentina");
const valentinaId = valentina.split("/")[2];
await family.page.goto(`${BASE}${valentina}`, { waitUntil: "networkidle" });

const lucia = await persona(browser, "Prof. Lucía M.", { viewport: PHONE });
watchErrors(lucia.page, errors);

await step(
  "the family page shows Aprendizajes with its example labels and today still to come",
  async () => {
    const page = family.page;
    await page.locator("h1", { hasText: "Lo que Valentina está aprendiendo" }).waitFor();
    const text = await page.locator("main").innerText();
    assert.match(text, /Escala de ejemplo, pendiente de confirmar con el colegio/i);
    assert.doesNotMatch(text, /Reglamento Interno|Plan Anual de Trabajo|\bPEI\b/);
    assert.match(text, /Datos de ejemplo/i);
    assert.match(text, /Bienestar/);
    assert.match(text, /Trabajado en 2026/i);
    assert.doesNotMatch(text, /%|ventana|herramienta/i);
    assert.doesNotMatch(text, /Llegó tarde una vez/);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(wide <= PHONE.width, `page is ${wide} px wide`);
  },
);

await step(
  "teacher marks attendance (one late) → the open family page shows it without a reload",
  async () => {
    const page = lucia.page;
    await page.goto(`${BASE}/docente/asistencia`);
    await page.locator("h1", { hasText: "Asistencia de hoy, 4.º B" }).waitFor();
    const row = page.locator("li", { hasText: "Valentina Quispe Torres" });
    assert.match(
      await page.locator("[data-attendance-key]").innerText(),
      /P Presente\s+T Tarde\s+FJ Falta justificada\s+F Falta/,
    );
    for (const name of ["Presente", "Tarde", "Falta justificada", "Falta"])
      assert.equal(await row.getByRole("radio", { name, exact: true }).count(), 1, name);
    await row.getByText("T", { exact: true }).click();
    const started = Date.now();
    await page.getByRole("button", { name: "Guardar asistencia de hoy" }).click();
    await page.getByText("Asistencia guardada · Una novedad.").waitFor();
    const saved = Date.now();
    await family.page.getByText("Llegó tarde una vez.").waitFor({ timeout: 10_000 });
    const shown = Date.now();
    latencies.push(["asistencia, save → family page updated", shown - saved, shown - started]);
    await family.page.locator("[data-live-refresh]", { hasText: "Recién actualizado" }).waitFor();
    // The teacher's page now says it is recorded, and by whom.
    await page.getByText(/Registrada · .* Prof\. Lucía M\./).waitFor();
  },
);

await step(
  "teacher adds an evidence entry → Aprendizajes shows it with the date and who",
  async () => {
    const page = lucia.page;
    await page.goto(`${BASE}/docente/aprendizajes`);
    await page.selectOption("#estudiante", { label: "Valentina Quispe Torres" });
    await page.selectOption("#curso", { label: "Matemática" });
    await Promise.all([
      page.waitForURL(/curso=/),
      page.getByRole("button", { name: "Abrir" }).click(),
    ]);
    await page.locator("h2", { hasText: "Valentina · Matemática" }).waitFor();
    await page.fill("#what", EVIDENCE);
    await page.selectOption("#statementId", { index: 1 });
    const started = Date.now();
    await page.getByRole("button", { name: "Registrar evidencia" }).click();
    await page.getByText("Evidencia registrada. La familia ya la ve.").waitFor();
    const saved = Date.now();
    const entry = family.page.locator("#mat li li", { hasText: EVIDENCE });
    await entry.waitFor({ timeout: 10_000 });
    const shown = Date.now();
    latencies.push(["evidencia, save → family page updated", shown - saved, shown - started]);
    assert.match(await entry.innerText(), /Jue\s27\smay/i);
    assert.match(await entry.innerText(), /Prof\.\sLucía\sM\./i);
    // The teacher sees it in «Lo último registrado».
    await page.locator("li", { hasText: EVIDENCE }).waitFor();
  },
);

await step(
  "a notice for 3.º A reaches that family through the change feed, not another family",
  async () => {
    const other = await persona(browser, "Carmen Paredes", { viewport: PHONE });
    const [rosaCursor, otherCursor] = [await cursorOf(family.page), await cursorOf(other.page)];
    // The family's calendar is open in another tab of the same session.
    const calendar = await family.ctx.newPage();
    watchErrors(calendar, errors);
    await calendar.goto(`${BASE}/calendario`, { waitUntil: "networkidle" });
    await calendar.locator("h1", { hasText: "Las fechas de" }).waitFor();
    assert.doesNotMatch(await calendar.locator("main").innerText(), /Evaluación de lectura/);
    const diego = await persona(browser, "Prof. Diego R.", { viewport: DESKTOP });
    watchErrors(diego.page, errors);
    await diego.page.goto(`${BASE}/docente/avisos`);
    await diego.page.locator("h1", { hasText: "3.º A" }).waitFor();
    await diego.page.getByText("Evaluación", { exact: true }).click();
    await diego.page.fill("#title", "Evaluación de lectura");
    await diego.page.fill("#startsOn", "2027-06-02");
    const started = Date.now();
    await diego.page.getByRole("button", { name: "Publicar para la sección" }).click();
    await diego.page.getByText("Publicado. Las familias de la sección ya lo ven.").waitFor();
    const saved = Date.now();
    const changes = await eventually(
      async () => {
        const cs = await changesAfter(family.page, rosaCursor);
        return cs.some((c) => c.kind === "evento") ? cs : null;
      },
      { timeout: 5_000, every: 50, what: "the notice in the family's feed" },
    );
    latencies.push([
      "evento, save → in the family's feed",
      Date.now() - saved,
      Date.now() - started,
    ]);
    const notice = changes.find((c) => c.kind === "evento");
    assert.deepEqual(Object.keys(notice).sort(), [
      "at",
      "entityId",
      "id",
      "kind",
      "sectionId",
      "studentId",
    ]);
    assert.ok(!JSON.stringify(changes).includes("lectura"), "the feed carries no content");
    // The open calendar shows it without a reload, as Mateo's (3.º A), with who registered it.
    const item = calendar.locator("main li", { hasText: "Evaluación de lectura · Mateo" }).first();
    await item.waitFor({ timeout: 10_000 });
    latencies.push([
      "evento, save → family calendar updated",
      Date.now() - saved,
      Date.now() - started,
    ]);
    assert.match(await item.innerText(), /Registrado por Prof\.\sDiego\sR\./i);
    await calendar.locator("[data-live-refresh]", { hasText: "Recién actualizado" }).waitFor();
    if (SHOTS)
      await calendar.screenshot({ path: `${SHOTS}/calendario-familia.png`, fullPage: true });
    await calendar.close();
    // The teacher's list shows it under «Lo que viene para la sección».
    await diego.page
      .locator("[data-section-events] li", { hasText: "Evaluación de lectura" })
      .waitFor();
    const otherChanges = await changesAfter(other.page, otherCursor);
    assert.equal(
      otherChanges.filter((c) => c.entityId === notice.entityId).length,
      0,
      "another family does not get the notice",
    );
    await other.ctx.close();
    await diego.ctx.close();
  },
);

await step("the feed and the page refuse whoever may not read them", async () => {
  const anon = await browser.newContext();
  const page = await anon.newPage();
  const r = await page.request.get(`${BASE}/api/cambios`);
  assert.equal(r.status(), 401);
  assert.match(r.headers()["cache-control"] ?? "", /no-store/);
  await anon.close();
  const other = await persona(browser, "Carmen Paredes", { viewport: PHONE });
  const res = await fetchAs(other.page, `/aprendizajes/${valentinaId}`);
  assert.equal(res.status, 404);
  await other.ctx.close();
});

await step("the student reads their own Aprendizajes from the student nav", async () => {
  const student = await persona(browser, "student:mateo", { viewport: PHONE });
  watchErrors(student.page, errors);
  await student.page.goto(`${BASE}/estudiante`);
  await student.page.getByRole("link", { name: "Aprendizajes" }).click();
  await student.page.locator("h1", { hasText: "Lo que usted está aprendiendo" }).waitFor();
  const text = await student.page.locator("main").innerText();
  assert.match(text, /GP - Social Sciences|Business/);
  assert.match(text, /Grupos por nivel/i);
  await student.ctx.close();
});

await step("no page errors", () => {
  assert.deepEqual(errors, []);
});

if (SHOTS) {
  await family.page.screenshot({ path: `${SHOTS}/academico-familia.png`, fullPage: true });
}
await family.ctx.close();
await lucia.ctx.close();
await browser.close();

for (const [what, afterSave, afterClick] of latencies) {
  console.log(
    `  latency · ${what}: ${afterSave} ms after the save returned (${afterClick} ms after the click)`,
  );
}
finish();
