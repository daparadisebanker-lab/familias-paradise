// The live demo (v2 §6): two views, Docente and Familia, each in its own browser context
// and signed in through its own signed view link from /dev/en-vivo. The five steps of the
// script, three times in a row, each visible on the other side within 1.5 s and without a
// reload, on the screen where the family now looks: the child's door on Inicio (attendance,
// the Momento's arrival), then the child's world and Bienestar; Aprendizajes; Calendario;
// and on the teacher's side Respuestas and «La semana». Nothing reaches the family before
// approval and delivery; «Reiniciar» brings back the start. Then: both views in ONE browser keep their own sessions; and, on a second
// server without FAMILIAS_DEMO, every /dev/en-vivo route is a 404 and the demo bar and the
// view cookies do nothing.
//
// Latency per step (save on one side → visible on the other) is printed at the end:
// `LIVE_LATENCY` lines, read by the report.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

import {
  assert,
  BASE,
  chromium,
  DESKTOP,
  eventually,
  finish,
  PHONE,
  resetDemo,
  SHOTS,
  step,
  watchErrors,
} from "./lib.mjs";

const VISIBLE_MS = 1500;
const RUNS = Number(process.env.EN_VIVO_RUNS ?? 3);

const browser = await chromium.launch();
await resetDemo(browser);
const errors = [];
const latencies = [];

// ── Presenter: /dev/en-vivo, choose Valentina (Global Primary) ────────────────────────
const presenter = await browser.newContext({ viewport: DESKTOP });
const entry = await presenter.newPage();
watchErrors(entry, errors);

async function chooseOnEntry(key) {
  await entry.goto(`${BASE}/dev/en-vivo`);
  await Promise.all([
    entry.waitForURL((u) => u.pathname === "/dev/en-vivo"),
    entry.locator(`[data-choose="${key}"]`).click(),
  ]);
  await entry.locator('[data-open-view="fp-docente"]').waitFor();
  return {
    docente: await entry.locator('[data-open-view="fp-docente"]').getAttribute("href"),
    familia: await entry.locator('[data-open-view="fp-familia"]').getAttribute("href"),
  };
}

let links;
await step("/dev links the live demo first; /dev/en-vivo lists the students by stage", async () => {
  await entry.goto(`${BASE}/dev`);
  const first = entry.locator("main a").first();
  assert.equal(await first.getAttribute("href"), "/dev/en-vivo");
  links = await chooseOnEntry("valentina");
  const text = await entry.locator("main").innerText();
  for (const stage of ["Early Years", "Global Primary", "Global Secondary"])
    assert.ok(text.includes(stage), stage);
  for (const name of ["Thiago", "Valentina", "Mateo", "Noelia", "Naomi"])
    assert.ok(text.includes(name), name);
  assert.match(links.docente, /^\/dev\/en-vivo\/abrir\?t=/);
  assert.match(links.familia, /^\/dev\/en-vivo\/abrir\?t=/);
  assert.ok(await entry.locator("svg[data-qr] path").count(), "the QR code");
  assert.doesNotMatch(text, /ventana|herramienta/i);
  if (SHOTS) await entry.screenshot({ path: `${SHOTS}/en-vivo-entrada.png`, fullPage: true });
});

// ── The two views, each in its own context, opened through the signed links ──────────
const docCtx = await browser.newContext({ viewport: DESKTOP });
const famCtx = await browser.newContext({ viewport: PHONE });
const doc = await docCtx.newPage();
const fam = await famCtx.newPage();
watchErrors(doc, errors);
watchErrors(fam, errors);
if (process.env.EN_VIVO_DEBUG)
  for (const [name, p] of [
    ["docente", doc],
    ["familia", fam],
  ])
    p.on("console", (m) => {
      if (m.type() === "error") console.log(`     [${name} console] ${m.text().slice(0, 2000)}`);
    });

await doc.goto(`${BASE}${links.docente}`);
await fam.goto(`${BASE}${links.familia}`);

const bar = (page) => page.locator("[data-demo-bar]");
const stepOf = async (page) => Number(await bar(page).getAttribute("data-step"));
const liveReady = (page) =>
  page.locator("[data-live-status][data-live-ready]").waitFor({ state: "attached" });

/** A reload clears this mark: the step asserts it is still there (no reload happened). */
const mark = (page) => page.evaluate(() => (window.__fpNoReload = true));
const unmarked = async (page) => !(await page.evaluate(() => window.__fpNoReload === true));

async function cursor(page, view) {
  return page.evaluate(
    async (v) => (await (await fetch(`/api/cambios?vista=${v}`)).json()).cursor,
    view,
  );
}
async function changesAfter(page, view, c) {
  return page.evaluate(
    async ([v, cur]) =>
      (await (await fetch(`/api/cambios?vista=${v}&desde=${encodeURIComponent(cur)}`)).json())
        .changes,
    [view, c],
  );
}

/** Go to the page of the current step for this view (the bar's «Ir al paso»). */
async function goToStep(page) {
  const href = await bar(page).locator("a", { hasText: "Ir al paso" }).getAttribute("href");
  await page.goto(`${BASE}${href}`);
  await liveReady(page);
  return href;
}

async function openBar(page) {
  const details = bar(page).locator("details");
  if (!(await details.evaluate((d) => d.open))) await bar(page).locator("summary").click();
}

/** Wait until `fn(arg)` on the other side is true; returns ms since `since`. */
async function visibleWithin(page, fn, arg, since, what) {
  try {
    await page.waitForFunction(fn, arg, { timeout: 10_000, polling: 25 });
  } catch (error) {
    const text = await page
      .locator("main")
      .innerText()
      .catch(() => "");
    console.log(`     ${what}: not visible; the page says:\n${text.slice(0, 600)}`);
    throw error;
  }
  const ms = Date.now() - since;
  assert.ok(ms <= VISIBLE_MS, `${what}: ${ms} ms (limit ${VISIBLE_MS})`);
  return ms;
}

/** The child's door on the family's Inicio (StageDoor, marked for the live layer). */
const door = (page) => page.locator(`[data-doors] article[data-live-student="${studentId}"]`);

/** One PNG: Docente at 1440 beside Familia at 390. */
async function sideBySide(name) {
  if (!SHOTS) return;
  const [d, f] = await Promise.all([
    doc.screenshot({ type: "png" }),
    fam.screenshot({ type: "png", fullPage: false }),
  ]);
  const ctx = await browser.newContext({ viewport: { width: 1440 + 390 + 48, height: 920 } });
  const p = await ctx.newPage();
  await p.setContent(
    `<body style="margin:0;background:#28282b;display:flex;gap:16px;padding:10px 16px;align-items:flex-start">
      <img style="width:1440px" src="data:image/png;base64,${d.toString("base64")}">
      <img style="width:390px" src="data:image/png;base64,${f.toString("base64")}">
    </body>`,
  );
  await p.screenshot({ path: `${SHOTS}/en-vivo-${name}.png` });
  await ctx.close();
}

let studentId = null;

await step("each view opens signed in as the right person, on the step's screen", async () => {
  await doc.waitForURL(/\/docente\/asistencia/);
  await fam.waitForURL((u) => u.pathname === "/");
  assert.equal(await stepOf(doc), 1);
  assert.equal(await stepOf(fam), 1);
  assert.match(await doc.locator("h1").first().innerText(), /Asistencia de hoy, 4\.º\sB/);
  assert.match(await fam.locator("main").innerText(), /Rosa/);
  assert.equal(
    await fam.evaluate(async () => (await fetch("/api/cambios?vista=familia")).status),
    200,
  );
  // Step 1 sends the family to Inicio, where each child has a door into their world.
  const famHref = await bar(fam).locator("a", { hasText: "Ir al paso" }).getAttribute("href");
  assert.equal(famHref, "/");
  const doorHref = await fam
    .locator("[data-doors] a.fp-door-link", { hasText: "Valentina" })
    .getAttribute("href");
  studentId = doorHref.split("/")[2];
  assert.match(studentId, /^[0-9a-f-]{36}$/);
});

const EVIDENCE = (n) => `Explicó a su grupo cómo medir el patio con pasos (vuelta ${n}).`;
const NOTICE = (n) => `Feria de lectura en familia ${n}`;
const REPLY = (n) => `Gracias por contarnos. En casa también midió la sala con pasos (${n}).`;
const DICTATION =
  "El martes Valentina midió el largo del patio con pasos y anotó cada medida en una tabla para compararlas con su grupo.";

async function runScript(n) {
  const shots = n === 1;
  const famCursor = await cursor(fam, "familia");

  await step(`run ${n} · 1 asistencia: the child's door and Bienestar update`, async () => {
    await goToStep(doc);
    await goToStep(fam);
    assert.equal(new URL(fam.url()).pathname, "/");
    assert.doesNotMatch(await door(fam).innerText(), /Llegó tarde hoy/);
    if (shots) await sideBySide("1-antes");
    await mark(doc);
    await mark(fam);
    const row = doc.locator("li", { hasText: "Valentina Quispe Torres" });
    await row.getByText("Tarde", { exact: true }).click();
    const clicked = Date.now();
    await doc.getByRole("button", { name: "Guardar asistencia de hoy" }).click();
    await doc.getByText(/Asistencia guardada/).waitFor();
    const saved = Date.now();
    await visibleWithin(
      fam,
      ([id, text]) => {
        const d = document.querySelector(`[data-doors] article[data-live-student="${id}"]`);
        return d?.innerText.includes(text) ?? false;
      },
      [studentId, "Llegó tarde hoy."],
      saved,
      "asistencia",
    );
    latencies.push([
      n,
      "1 asistencia → puerta en Inicio",
      Date.now() - saved,
      Date.now() - clicked,
    ]);
    await fam
      .locator("[data-live-status], [data-live-refresh]", { hasText: "Recién actualizado" })
      .first()
      .waitFor();
    // The highlight lands on this child's door, not on the others.
    await fam
      .locator(`[data-doors] article[data-live-student="${studentId}"][data-live-flash]`)
      .waitFor({ timeout: 2000 });
    await eventually(async () => (await stepOf(fam)) === 2 && (await stepOf(doc)) === 2, {
      timeout: 3000,
      every: 100,
      what: "both bars on step 2",
    });
    assert.ok(!(await unmarked(doc)) && !(await unmarked(fam)), "no reload");
    if (shots) await sideBySide("1-asistencia");
    // Bienestar keeps the record of the month (a page load, after the timed part).
    await fam.goto(`${BASE}/bienestar/${studentId}`);
    assert.match(await fam.locator("main").innerText(), /Llegó tarde una vez\./);
  });

  await step(
    `run ${n} · 2 Momento: nothing reaches the family before approval and the send`,
    async () => {
      await goToStep(doc);
      await goToStep(fam);
      await mark(fam);
      const famBefore = await fam.locator("main").innerText();
      // Capture by demo dictation (no microphone), for the preselected student.
      await doc.getByRole("button", { name: "Dictar por escrito · solo demo" }).first().click();
      await doc.locator("#dictado").fill(DICTATION);
      await doc.getByRole("button", { name: "Usar este dictado" }).click();
      const upload = doc.waitForResponse((r) => r.url().endsWith("/docente/captura/subir"));
      await doc.getByRole("button", { name: "Guardar el momento" }).click();
      const res = await upload;
      assert.equal(res.status(), 200);
      // Draft and checks: review shows it «Lista»; the family still sees nothing new.
      await doc.goto(`${BASE}/docente/revision`);
      const row = doc.locator('button[id^="row-"]', { hasText: "Valentina Q." });
      await eventually(
        async () => {
          await doc.reload();
          return /listo/i.test(await row.locator("span.type-record").last().innerText());
        },
        { timeout: 30_000, what: "the draft to pass the checks" },
      );
      await row.click();
      if (shots) await sideBySide("2-revision");
      await doc.getByRole("button", { name: "Aprobar este Momento" }).click();
      await eventually(
        async () => /aprobado/i.test(await row.locator("span.type-record").last().innerText()),
        { timeout: 10_000, what: "approved" },
      );
      await fam.waitForTimeout(VISIBLE_MS);
      assert.equal(await fam.locator("main").innerText(), famBefore, "approved, not sent: nothing");
      const early = await changesAfter(fam, "familia", famCursor);
      assert.ok(
        !early.some((c) => c.kind.startsWith("ventana") && c.studentId === studentId),
        "no window change in the family's feed before the send",
      );
      assert.equal(await stepOf(fam), 2);
      // «Adelantar al viernes 4:00 p. m.»: the shared clock moves and the real job runs.
      await mark(doc);
      await openBar(doc);
      const clicked = Date.now();
      await bar(doc).getByRole("button", { name: "Adelantar al viernes 4:00 p. m." }).click();
      await visibleWithin(
        fam,
        (id) =>
          !!document.querySelector(
            `[data-doors] article[data-live-student="${id}"] [data-door-momento="nuevo"]`,
          ),
        studentId,
        clicked,
        "the Momento delivered",
      );
      latencies.push([
        n,
        "2 adelantar + envío → puerta en Inicio",
        Date.now() - clicked,
        Date.now() - clicked,
      ]);
      const after = await changesAfter(fam, "familia", famCursor);
      const delivered = after.find(
        (c) => c.kind === "ventana_entregada" && c.studentId === studentId,
      );
      assert.ok(delivered, "the delivery reached the family's feed");
      assert.ok(!(await unmarked(fam)), "no reload on the family side");
      // The status line prints the demo's new time (Friday afternoon), not the old one.
      await fam
        .locator("[data-live-status]", { hasText: /Recién actualizado\s·\s4:\d\d\sp\.\sm\./ })
        .waitFor({ timeout: 3000 });
      await bar(doc)
        .locator("[data-demo-clock]", { hasText: /vie\s28\smay\s·\s4:0\d\sp\.\sm\./i })
        .waitFor({ state: "attached" });
      await eventually(async () => (await stepOf(fam)) === 3, { timeout: 3000, every: 100 });
      if (shots) await sideBySide("2-momento");
      // Through the door into the child's world: the Momento leads it, one action to open.
      await door(fam).locator("a.fp-door-link").click();
      await fam.waitForURL((u) => u.pathname === `/espacios/${studentId}`);
      await fam.locator('[data-world-root] [data-world-momento="nuevo"]').waitFor();
      assert.ok(await fam.locator("[data-open-momento]").isVisible(), "«Ver el Momento»");
      if (shots) await sideBySide("2-mundo");
    },
  );

  await step(`run ${n} · 3 aprendizaje: the evidence shows in Aprendizajes`, async () => {
    await goToStep(doc);
    await goToStep(fam);
    await mark(fam);
    const sel = doc.locator("#estudiante");
    if (await sel.count())
      await doc.selectOption("#estudiante", { label: "Valentina Quispe Torres" });
    await doc.selectOption("#curso", { label: "Matemática" });
    await Promise.all([
      doc.waitForURL(/curso=/),
      doc.getByRole("button", { name: "Abrir" }).click(),
    ]);
    await doc.locator("h2", { hasText: "Valentina · Matemática" }).waitFor();
    await doc.fill("#what", EVIDENCE(n));
    await doc.selectOption("#statementId", { index: 1 });
    const clicked = Date.now();
    await doc.getByRole("button", { name: "Registrar evidencia" }).click();
    await doc.getByText("Evidencia registrada. La familia ya la ve.").waitFor();
    const saved = Date.now();
    await visibleWithin(
      fam,
      (t) => document.querySelector("main")?.innerText.includes(t),
      EVIDENCE(n),
      saved,
      "evidencia",
    );
    latencies.push([n, "3 evidencia → Aprendizajes", Date.now() - saved, Date.now() - clicked]);
    assert.ok(!(await unmarked(fam)), "no reload");
    await eventually(async () => (await stepOf(fam)) === 4, { timeout: 3000, every: 100 });
    if (shots) await sideBySide("3-aprendizajes");
  });

  await step(`run ${n} · 4 evento: the notice shows in the family calendar`, async () => {
    await goToStep(doc);
    await goToStep(fam);
    assert.match(fam.url(), /\/calendario$/);
    await mark(fam);
    await doc.getByText("Evaluación", { exact: true }).click();
    await doc.fill("#title", NOTICE(n));
    await doc.fill("#startsOn", "2027-06-02");
    const clicked = Date.now();
    await doc.getByRole("button", { name: "Publicar para la sección" }).click();
    await doc.getByText("Publicado. Las familias de la sección ya lo ven.").waitFor();
    const saved = Date.now();
    await fam.waitForFunction(
      (t) => document.querySelector("main")?.innerText.includes(t),
      NOTICE(n),
      { timeout: 10_000, polling: 25 },
    );
    const ms = Date.now() - saved;
    assert.ok(ms <= VISIBLE_MS, `evento: ${ms} ms`);
    latencies.push([n, "4 aviso → Calendario", ms, Date.now() - clicked]);
    assert.ok(!(await unmarked(fam)), "no reload");
    await eventually(async () => (await stepOf(doc)) === 5, { timeout: 3000, every: 100 });
    if (shots) await sideBySide("4-calendario");
  });
}

async function replyStep(n, windowId) {
  await step(`run ${n} · 5 respuesta: the family's reply lands in the tutor's inbox`, async () => {
    // «La semana» before the reply: its Respuestas panel counts what waits.
    await doc.goto(`${BASE}/docente`);
    const weekPanel = doc.locator('[data-week-work] [data-job="respuestas"]');
    const weekBefore = await weekPanel.innerText();
    await goToStep(doc);
    assert.match(doc.url(), /\/docente\/respuestas/);
    await mark(doc);
    await fam.goto(`${BASE}/ventana/${windowId}/responder`);
    const write = fam.getByRole("button", { name: "Prefiero escribir" });
    await write.or(fam.locator("#respuesta")).first().waitFor();
    if (await write.isVisible()) await write.click();
    await fam.locator("#respuesta").fill(REPLY(n));
    await fam.getByRole("button", { name: "Revisar antes de enviar" }).click();
    const clicked = Date.now();
    await fam.getByRole("button", { name: /^Enviar a / }).click();
    await fam.getByRole("heading", { name: "Recibido." }).waitFor();
    const saved = Date.now();
    await doc.waitForFunction(
      (t) => document.querySelector("main")?.innerText.includes(t),
      REPLY(n),
      { timeout: 10_000, polling: 25 },
    );
    const ms = Date.now() - saved;
    assert.ok(ms <= VISIBLE_MS, `respuesta: ${ms} ms`);
    latencies.push([n, "5 respuesta → bandeja de la tutoría", ms, Date.now() - clicked]);
    assert.ok(!(await unmarked(doc)), "no reload on the tutor side");
    await eventually(async () => (await stepOf(doc)) === 6, { timeout: 3000, every: 100 });
    if (n === 1) await sideBySide("5-respuesta");
    await doc.goto(`${BASE}/docente`);
    const weekAfter = await weekPanel.innerText();
    assert.notEqual(weekAfter, weekBefore, "«La semana» counts the new reply");
    assert.match(weekAfter, /sin leer/);
  });
}

async function resetFromBar(n) {
  await step(`run ${n} · «Reiniciar» returns both views to the start`, async () => {
    await doc.goto(`${BASE}/docente/respuestas`);
    await openBar(doc);
    await bar(doc).getByRole("button", { name: "Reiniciar", exact: true }).click();
    await eventually(async () => (await stepOf(doc)) === 1, { timeout: 10_000, every: 100 }).catch(
      async (error) => {
        console.log(
          `     docente at ${doc.url()}:\n${(await doc.locator("body").innerText()).slice(0, 400)}`,
        );
        throw error;
      },
    );
    await fam.goto(`${BASE}/aprendizajes/${studentId}`);
    assert.equal(await stepOf(fam), 1);
    const learning = await fam.locator("main").innerText();
    assert.doesNotMatch(learning, /Llegó tarde una vez/);
    assert.ok(!learning.includes(EVIDENCE(n)), "the evidence is gone");
    await fam.goto(`${BASE}/calendario`);
    assert.ok(!(await fam.locator("main").innerText()).includes(NOTICE(n)), "the notice is gone");
    await fam.goto(`${BASE}/`);
    const back = await door(fam).innerText();
    assert.doesNotMatch(back, /Llegó tarde hoy/);
    assert.equal(await door(fam).locator('[data-door-momento="nuevo"]').count(), 0);
    await doc.goto(`${BASE}/docente/respuestas`);
    assert.ok(!(await doc.locator("main").innerText()).includes(REPLY(n)), "the reply is gone");
    await bar(doc)
      .locator("[data-demo-clock]", { hasText: /jue\s27\smay\s·\s10:0\d\sa\.\sm\./i })
      .waitFor({ state: "attached" });
  });
}

for (let n = 1; n <= RUNS; n += 1) {
  const famCursor = await cursor(fam, "familia");
  await runScript(n);
  // The delivered window, for the reply step.
  const delivered = (await changesAfter(fam, "familia", famCursor)).find(
    (c) => c.kind === "ventana_entregada" && c.studentId === studentId,
  );
  const windowId = delivered?.entityId ?? null;
  if (windowId) await replyStep(n, windowId);
  else await step(`run ${n} · 5 respuesta`, async () => assert.fail("no delivered window"));
  await resetFromBar(n);
}

await step("the side-by-side page frames both views (demo mode only)", async () => {
  await entry.goto(`${BASE}/dev/en-vivo/lado-a-lado`);
  const frames = entry.locator("iframe[data-pane]");
  assert.equal(await frames.count(), 2);
  await eventually(
    async () => (await entry.frames().filter((f) => /\/docente\/|\/$/.test(f.url())).length) >= 2,
    { timeout: 20_000, what: "both panes loaded" },
  );
  await entry.waitForTimeout(1500);
  if (SHOTS) await entry.screenshot({ path: `${SHOTS}/en-vivo-lado-a-lado.png` });
});

await step("the printable script renders, in Spanish, with the approved wording", async () => {
  await entry.goto(`${BASE}/dev/en-vivo/guion`);
  const text = await entry.locator("main").innerText();
  assert.match(text, /7 minutos/);
  assert.match(text, /Lo que no se afirma/i);
  assert.doesNotMatch(text, /ventana|herramienta|!|colegio Cambridge/i);
  if (SHOTS) await entry.screenshot({ path: `${SHOTS}/en-vivo-guion.png`, fullPage: true });
});

await step("both views in ONE browser keep their own sessions", async () => {
  const one = await browser.newContext({ viewport: DESKTOP });
  const a = await one.newPage();
  const b = await one.newPage();
  const fresh = await chooseOnEntry("valentina");
  await a.goto(`${BASE}${fresh.docente}`);
  await b.goto(`${BASE}${fresh.familia}`);
  await a.reload();
  await b.reload();
  assert.match(a.url(), /\/docente\//);
  assert.match(await a.locator("[data-staff-shell]").innerText(), /Docentes/);
  assert.match(await b.locator("main").innerText(), /Rosa/);
  const names = (await one.cookies()).map((c) => c.name).sort();
  assert.deepEqual(names, ["fp_view_docente", "fp_view_familia"]);
  // A family page in this browser is the family; a teacher page is the teacher.
  assert.equal((await a.request.get(`${BASE}/docente/panel`, { maxRedirects: 0 })).status(), 200);
  assert.equal((await b.request.get(`${BASE}/`, { maxRedirects: 0 })).status(), 200);
  await one.close();
});

await step("a signed view link cannot be altered, and lands only in its own view", async () => {
  const t = new URL(links.familia, BASE).searchParams.get("t");
  const tampered = t.slice(0, -2) + (t.endsWith("A") ? "BB" : "AA");
  const r = await entry.request.get(`${BASE}/dev/en-vivo/abrir?t=${tampered}`, {
    maxRedirects: 0,
  });
  assert.equal(r.status(), 404);
  const none = await entry.request.get(`${BASE}/dev/en-vivo/abrir`, { maxRedirects: 0 });
  assert.equal(none.status(), 404);
});

// ── Without demo mode: nothing of this exists ─────────────────────────────────────────
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

if (process.env.EN_VIVO_SKIP_NODEMO !== "1")
  await step(
    "without FAMILIAS_DEMO: /dev/en-vivo routes 404, no demo bar, view cookies inert",
    async () => {
      const port = await freePort();
      const base = `http://localhost:${port}`;
      const work = mkdtempSync(join(process.cwd(), ".data", "e2e-nodemo-"));
      const env = { ...process.env };
      for (const k of ["FAMILIAS_DEMO", "FAMILIAS_DEMO_NOW", "FAMILIAS_DEMO_ALLOW_REAL_DATABASE"])
        env[k] = ""; // Empty, not deleted: `next start` would read a deleted one from .env.local.
      Object.assign(env, {
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        APP_URL: base,
        DATABASE_URL: "",
        PGLITE_DATA_DIR: join(work, "pglite"),
        MEDIA_DIR: join(work, "media"),
        TRANSCRIBER: "fixture",
        DRAFTER: "fixture",
        MESSENGER: "fixture",
        MEDIA_STORE: "local",
        MONITOR: "console",
        LOG_LEVEL: "error",
      });
      const server = spawn(
        process.execPath,
        [join(process.cwd(), "node_modules/next/dist/bin/next"), "start", "--port", String(port)],
        { cwd: process.cwd(), env, stdio: "ignore", detached: true },
      );
      try {
        await eventually(
          async () => (await fetch(`${base}/entrar`, { redirect: "manual" })).status === 200,
          { timeout: 120_000, what: "the second server" },
        );
        const t = new URL(links.familia, BASE).searchParams.get("t");
        for (const path of [
          "/dev/en-vivo",
          "/dev/en-vivo/lado-a-lado",
          "/dev/en-vivo/guion",
          "/dev/en-vivo/telefono",
          `/dev/en-vivo/abrir?t=${t}`,
        ]) {
          const r = await fetch(`${base}${path}`, { redirect: "manual" });
          assert.equal(r.status, 404, path);
        }
        // A browser that still holds view cookies is simply signed out here.
        const cookie =
          "fp_view_familia=eyJhbGciOiJIUzI1NiJ9.e30.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        const home = await fetch(`${base}/`, { redirect: "manual", headers: { cookie } });
        assert.ok([302, 303, 307].includes(home.status), `/ → ${home.status}`);
        const feed = await fetch(`${base}/api/cambios?vista=familia`, { headers: { cookie } });
        assert.equal(feed.status, 401);
        const page = await fetch(`${base}/entrar`, {
          headers: { cookie, "x-fp-live-view": "familia" },
        });
        const html = await page.text();
        assert.ok(!html.includes("data-demo-bar"), "no demo bar");
        assert.equal(page.headers.get("x-frame-options"), "DENY");
        assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
      } finally {
        try {
          process.kill(-server.pid, "SIGTERM");
        } catch {
          // gone
        }
        rmSync(work, { recursive: true, force: true });
      }
    },
  );

await step("no page errors on either view", async () => {
  assert.deepEqual(errors, []);
});

console.log("\nlatency (ms): run · step · save → visible on the other side · click → visible");
for (const [n, what, saved, clicked] of latencies)
  console.log(`LIVE_LATENCY ${n} · ${what} · ${saved} · ${clicked}`);

await browser.close();
finish();
