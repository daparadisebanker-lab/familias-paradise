// The illustrated calendar end to end (owner's brief §4): the gallery passes axe, holds at
// 320 px and has 44 px controls; the month grid moves by keyboard between days and months;
// every date drawn carries its source line; and the family Inicio shows when the next
// Momento arrives as a date block (Friday 28 May 2027, 4:00 p. m. on the demo clock).
// Fictional seed and example dates only.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { assert, BASE, chromium, finish, persona, PHONE, resetDemo, step } from "./lib.mjs";

const pnpmStore = join(process.cwd(), "node_modules", ".pnpm");
const axeDir = readdirSync(pnpmStore).find((d) => d.startsWith("axe-core@"));
const AXE = axeDir
  ? readFileSync(join(pnpmStore, axeDir, "node_modules", "axe-core", "axe.min.js"), "utf8")
  : null;

const GALLERY = `${BASE}/dev/galeria/calendario`;
const browser = await chromium.launch();
await resetDemo(browser);

await step(
  "the calendar gallery passes axe, one h1, 44 px controls, no sideways scroll",
  async () => {
    const ctx = await browser.newContext({ viewport: PHONE, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(GALLERY, { waitUntil: "networkidle" });
    const problems = [];
    if (AXE) {
      await page.addScriptTag({ content: AXE });
      const violations = await page.evaluate(async () => {
        const r = await window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
        });
        return r.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`);
      });
      problems.push(...violations);
    }
    const manual = await page.evaluate(() => {
      const out = [];
      if (document.querySelectorAll("h1").length !== 1) out.push("h1 count");
      if (document.querySelectorAll("main").length !== 1) out.push("main count");
      for (const el of document.querySelectorAll("a[href], button")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || getComputedStyle(el).display === "inline") continue;
        if (r.height < 44) out.push(`target «${el.textContent.trim().slice(0, 30)}» ${r.height}`);
      }
      return out;
    });
    problems.push(...manual);
    await page.setViewportSize({ width: 320, height: 640 });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    if (wide > 320) problems.push(`${wide} px wide at 320 px`);
    await ctx.close();
    assert.deepEqual(problems, []);
  },
);

await step("every date drawn carries its source, and example dates say so", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(GALLERY, { waitUntil: "networkidle" });
  const rows = await page
    .locator("li[data-kind]")
    .evaluateAll((els) => els.map((el) => ({ kind: el.dataset.kind, text: el.textContent })));
  assert.ok(rows.length > 10, `${rows.length} dated rows`);
  for (const r of rows) {
    assert.match(r.text, /Fuente: |Registrado por |Fecha de ejemplo/, `${r.kind}: ${r.text}`);
    if (/\(ejemplo\)/.test(r.text)) assert.match(r.text, /Fecha de ejemplo/);
  }
  // A Momento's source is the app's weekly calendar; new copy says «Momento», not «ventana».
  const momento = rows.find((r) => r.kind === "momento");
  assert.match(momento.text, /Fuente: calendario semanal de Familias Paradise/);
  const calendarText = await page.locator("main").innerText();
  assert.doesNotMatch(calendarText, /ventana/i);
  await ctx.close();
});

await step("the month grid moves by keyboard between days and months", async () => {
  const ctx = await browser.newContext({ viewport: PHONE, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(GALLERY, { waitUntil: "networkidle" });
  const view = page.locator("#mes-telefono");
  const grid = view.getByRole("grid");
  const heading = view.locator("h3").first();
  const month = async () => (await heading.textContent()).trim();
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute("data-day"));
  const selected = () => grid.locator('[aria-selected="true"]').getAttribute("data-day");

  // One Tab stop: today, marked as the current date.
  const today = grid.locator('[aria-current="date"]');
  assert.equal(await today.getAttribute("data-day"), "2027-05-27");
  assert.equal(await today.getAttribute("tabindex"), "0");
  assert.equal(await grid.locator('[tabindex="0"]').count(), 1);
  await today.focus();
  assert.match(await today.innerText(), /jueves 27 de mayo de 2027, hoy: /);

  await page.keyboard.press("ArrowRight");
  assert.equal(await focused(), "2027-05-28");
  assert.equal(await selected(), "2027-05-28");
  await page.keyboard.press("ArrowDown"); // 4 June: into the next month
  assert.equal(await focused(), "2027-06-04");
  assert.equal(await month(), "junio de 2027");
  await page.keyboard.press("Home");
  assert.equal(await focused(), "2027-05-31"); // the week's Monday is still in May
  assert.equal(await month(), "mayo de 2027");
  await page.keyboard.press("End");
  assert.equal(await focused(), "2027-06-06");
  await page.keyboard.press("PageUp");
  assert.equal(await focused(), "2027-05-06");
  await page.keyboard.press("ArrowUp");
  assert.equal(await focused(), "2027-04-29");
  assert.equal(await month(), "abril de 2027");

  // The chosen day is listed under the grid with its source.
  const day = view.locator("[data-selected-day]");
  assert.equal(await day.getAttribute("data-selected-day"), "2027-04-29");

  // Buttons change month too, and stop at the first month of the school year.
  await view.getByRole("button", { name: /^Mes anterior/ }).click();
  assert.equal(await month(), "marzo de 2027");
  assert.ok(await view.getByRole("button", { name: /^Mes anterior/ }).isDisabled());
  await page.keyboard.press("PageUp"); // clamps to 1 March: nothing before the year
  await view.getByRole("button", { name: /^Mes siguiente/ }).click();
  assert.equal(await month(), "abril de 2027");

  // A click selects a day.
  await grid.locator('[data-day="2027-04-02"]').click();
  assert.equal(await selected(), "2027-04-02");
  assert.match(await day.innerText(), /Momento de la semana/);
  await ctx.close();
});

await step(
  "Inicio shows when the next Momento arrives, as a date block with its source",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const block = page.locator("[data-next-momento]");
    assert.equal(await block.getAttribute("data-next-momento"), "2027-05-28");
    const text = (await block.innerText()).replace(/ /g, " ");
    assert.match(text, /Próximo Momento/i);
    assert.match(text, /Llega el viernes 28, 4:00 p\. m\./);
    assert.doesNotMatch(text, /p\. m\.\./);
    assert.match(text, /Fuente: calendario semanal de Familias Paradise/i);
    assert.equal(await block.locator("time").getAttribute("datetime"), "2027-05-28");
    // Said once: the footer no longer repeats it.
    assert.equal(await page.getByText(/El próximo Momento llega/).count(), 0);
    await ctx.close();
  },
);

await step(
  "Inicio names each school activity once, says whose it is, undated, with a generic source",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const strip = page.locator("[data-activities]");
    // Under the next Momento, never on a day.
    const order = await page.evaluate(() => {
      const a = document.querySelector("[data-next-momento]");
      const b = document.querySelector("[data-activities]");
      return a && b ? a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING : 0;
    });
    assert.ok(order, "the activities sit under «Próximo Momento»");
    const named = await strip
      .locator("[data-activity]")
      .evaluateAll((els) => els.map((el) => el.dataset.activity));
    assert.equal(new Set(named).size, named.length, "no activity is named twice");
    // Thiago (Early Years) sits no exams; the talent show is his alone.
    assert.doesNotMatch(await strip.locator('[data-activity="3"]').innerText(), /Thiago/);
    assert.doesNotMatch(await strip.locator('[data-activity="14"]').innerText(), /Mateo|Valentina/);
    const text = (await strip.innerText()).replace(/ /g, " ");
    assert.match(text, /Radio Online Escolar\s+Un día a la semana/);
    assert.match(
      text,
      /a través de BEST English Centre \(PE030\), nuestro Centro Examinador Autorizado de Cambridge English/,
    );
    assert.match(text, /Fuente: plan de actividades del colegio 2027/i);
    assert.doesNotMatch(text, /\b\d{1,2} (de )?(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)/i);
    // Owner's decision 2: no family page names the school's internal documents.
    const all = await page.locator("body").innerText();
    assert.doesNotMatch(
      all,
      /Plan Anual|Plan Internacional|\bPEI\b|Proyecto Educativo|Reglamento/i,
    );
    await ctx.close();
  },
);

await browser.close();
finish();
