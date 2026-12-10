// End-to-end checks of the capture screen (E2) in a real browser with fake media devices.
// Run by `pnpm test:e2e` (tests/e2e/run.mjs); alone: BASE=<demo app> node tests/e2e/capture.e2e.mjs
//
// The script resets the demo database first, so it is repeatable. Fictional seed only.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE ?? "http://localhost:3110";
const SHOTS = process.env.SHOTS ?? null;
const FAKE_MEDIA = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"];

// A small PNG (sharp is a dependency of the app, so it is available here).
const sharp = require("sharp");
const photoPng = await sharp({
  create: { width: 800, height: 600, channels: 3, background: { r: 117, g: 188, b: 156 } },
})
  .png()
  .toBuffer();

const results = [];
async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - started });
    console.log(`ok   ${name} (${Date.now() - started} ms)`);
  } catch (error) {
    results.push({ name, ok: false });
    console.log(
      `FAIL ${name}\n     ${String(error?.stack ?? error)
        .split("\n")
        .slice(0, 4)
        .join("\n     ")}`,
    );
  }
}

async function signIn(page, who) {
  await page.goto(`${BASE}/dev`);
  await page.locator("form", { hasText: who }).first().getByRole("button").first().click();
  await page.waitForURL((u) => !u.pathname.startsWith("/dev"));
}

async function openCapture(page) {
  await page.goto(`${BASE}/docente/captura`);
  await page.waitForSelector("[data-capture-screen]");
}

function watchErrors(page, bucket) {
  page.on("pageerror", (e) => bucket.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(m.text())
    )
      bucket.push(`console: ${m.text().slice(0, 300)}`);
  });
}

async function record(page, ms) {
  await page.getByRole("button", { name: "Grabar un momento" }).click();
  await page.getByRole("button", { name: "Terminar la grabación" }).waitFor();
  await page.waitForTimeout(ms);
  await page.getByRole("button", { name: "Terminar la grabación" }).click();
  await page.getByRole("button", { name: "Guardar el momento" }).waitFor();
}

const selectedName = (page) => page.locator("#capture-name").innerText();

const browser = await chromium.launch({ args: FAKE_MEDIA });

// Fresh demo data.
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dev`);
  await page.getByRole("button", { name: "Borrar y volver a cargar los datos de la demo" }).click();
  await page.waitForURL(/reset=1/);
  await ctx.close();
}

const errors = [];
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  permissions: ["microphone", "camera"],
});
const page = await ctx.newPage();
watchErrors(page, errors);
await signIn(page, "Prof. Lucía M.");

await step("V07 shows the tutor's missing students, progress and close time", async () => {
  await openCapture(page);
  await page.getByText("Les falta esta semana · 2 de 17").waitFor();
  assert.equal(
    await page.getByRole("main").getByRole("list").first().getByRole("button").count(),
    2,
  );
  await page.getByText("15 de 17 con momento").waitFor();
  await page.getByText("Cierre: vie 3:00 p. m.").waitFor();
  await page.getByText("Ausentes esta semana: Antonella V.").waitFor();
});

let firstStudent = "";
await step(
  "records with the fake microphone, attaches a confirmed photo and saves (real upload)",
  async () => {
    const started = Date.now();
    firstStudent = await selectedName(page);
    await record(page, 3000);
    await page
      .getByTestId("foto")
      .setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: photoPng });
    await page.getByLabel("Solo aparece este estudiante o su trabajo").check();
    const upload = page.waitForResponse((r) => r.url().endsWith("/docente/captura/subir"));
    await page.getByRole("button", { name: "Guardar el momento" }).click();
    const response = await upload;
    const body = await response.json();
    assert.equal(response.status(), 200, JSON.stringify(body));
    assert.equal(body.ok, true);
    assert.equal(body.duplicate, false);
    assert.equal(body.windowStatus, "capturado");
    assert.equal(body.hasPhoto, true);
    assert.match(
      body.audioUrl,
      /^\/media\/capturas\/.+\/voz\.(webm|ogg|m4a)\?exp=\d+&sig=[0-9a-f]{64}$/,
    );
    await page.getByText("Guardado", { exact: true }).waitFor();
    await page.getByRole("button", { name: `${firstStudent} · guardado` }).waitFor();
    // The signed URL serves the audio; a tampered signature does not.
    const ok = await page.request.get(`${BASE}${body.audioUrl}`);
    assert.equal(ok.status(), 200);
    assert.match(ok.headers()["content-type"], /^audio\//);
    const tampered = body.audioUrl.replace(
      /sig=([0-9a-f])/,
      (_, c) => `sig=${c === "0" ? "1" : "0"}`,
    );
    const bad = await page.request.get(`${BASE}${tampered}`);
    assert.equal(bad.status(), 404);
    console.log(`     tap-to-saved with a 3 s recording: ${Date.now() - started} ms`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-saved.png`, fullPage: true });
  },
);

await step(
  "the server agrees after a reload: progress moved and the student left the list",
  async () => {
    await openCapture(page);
    await page.getByText("16 de 17 con momento").waitFor();
    await page.getByText("Les falta esta semana · 1 de 17").waitFor();
  },
);

let secondStudent = "";
await step(
  "offline: the capture is queued, survives a reload, and uploads when the connection returns",
  async () => {
    secondStudent = await selectedName(page);
    await ctx.setOffline(true);
    await record(page, 2000);
    await page.getByRole("button", { name: "Guardar el momento" }).click();
    await page
      .getByText("Quedó en este teléfono. Se enviará solo cuando vuelva la señal.")
      .waitFor();
    await page.getByTestId("sin-senal").waitFor();
    const item = page.getByTestId("queue-item");
    await item.waitFor();
    assert.match(await item.innerText(), /Esperando señal/);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-offline.png`, fullPage: true });

    // Back online but the upload endpoint is unreachable: reload, the item is still there.
    await page.route("**/docente/captura/subir", (route) => route.abort("failed"));
    await ctx.setOffline(false);
    await openCapture(page);
    await page.getByTestId("queue-item").waitFor();
    assert.match(await page.getByTestId("queue-item").innerText(), new RegExp(secondStudent));

    // The connection returns: the queue drains on its own.
    await page.unroute("**/docente/captura/subir");
    const upload = page.waitForResponse((r) => r.url().endsWith("/docente/captura/subir"), {
      timeout: 70_000,
    });
    await ctx.setOffline(true);
    await ctx.setOffline(false);
    const response = await upload;
    assert.equal(response.status(), 200);
    await page.getByTestId("queue-item").waitFor({ state: "detached", timeout: 15_000 });
    await openCapture(page);
    await page.getByText("17 de 17 con momento").waitFor();
    await page.getByText("Todos tienen su momento", { exact: true }).waitFor();
  },
);

await step("a lost answer is retried with the same id and never stored twice", async () => {
  await page.getByRole("button", { name: "Ver toda la sección" }).click();
  await page.getByRole("button", { name: /^Lucas C\./ }).click();
  let calls = 0;
  const bodies = [];
  await page.route("**/docente/captura/subir", async (route) => {
    calls += 1;
    const response = await route.fetch();
    bodies.push(await response.json());
    if (calls === 1) await route.fulfill({ status: 503, body: "{}" });
    else await route.fulfill({ response });
  });
  await record(page, 1500);
  await page.getByRole("button", { name: "Guardar el momento" }).click();
  for (let waited = 0; calls < 2 && waited < 30_000; waited += 250) await page.waitForTimeout(250);
  await page.getByTestId("queue-item").waitFor({ state: "detached", timeout: 15_000 });
  await page.unroute("**/docente/captura/subir");
  assert.ok(calls >= 2, `expected a retry, got ${calls} call(s)`);
  assert.equal(bodies[0].duplicate, false);
  assert.equal(bodies[1].duplicate, true);
  assert.equal(bodies[1].captureId, bodies[0].captureId);
});

await step("photo capture is disabled for a student without image consent", async () => {
  await openCapture(page);
  await page.getByRole("button", { name: "Ver toda la sección" }).click();
  await page.getByRole("button", { name: /^Camila R\./ }).click();
  await page.getByText("Sin permiso de imagen · solo voz").first().waitFor();
  assert.equal(await page.getByTestId("foto").count(), 0);
});

await step("keyboard only: record, stop and save without losing focus", async () => {
  await page.getByRole("button", { name: /^Joaquín P\./ }).press("Enter");
  await page.getByRole("button", { name: "Grabar un momento" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Terminar la grabación" }).waitFor();
  await page.waitForTimeout(1500);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Guardar el momento" }).waitFor();
  const focused = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body) return null;
      return a.getAttribute("aria-label") ?? ((a.textContent ?? "").trim() || a.tagName);
    });
  assert.ok(
    ["Escuchar la grabación", "Guardar el momento"].includes(await focused()),
    "focus should stay in the review row",
  );
  await page.getByRole("button", { name: "Guardar el momento" }).focus();
  await page.keyboard.press("Enter");
  await page.getByText("Guardado", { exact: true }).waitFor();
  assert.notEqual(await focused(), null, "focus fell to <body> after saving");
});

await step("the upload endpoint refuses a family's session and a foreign origin", async () => {
  const fam = await browser.newContext();
  const fp = await fam.newPage();
  await signIn(fp, "Rosa Torres");
  const r = await fp.request.post(`${BASE}/docente/captura/subir`, { multipart: { meta: "{}" } });
  assert.equal(r.status(), 403);
  assert.equal((await r.json()).code, "not_staff");
  const x = await page.request.post(`${BASE}/docente/captura/subir`, {
    headers: { origin: "https://example.com" },
    multipart: { meta: "{}" },
  });
  assert.equal(x.status(), 403);
  await fam.close();
});

await ctx.close();

await step("Early Years: dictation (demo), the child's own words and a drawing", async () => {
  const ey = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["microphone"],
  });
  const p = await ey.newPage();
  watchErrors(p, errors);
  await signIn(p, "Miss Carla V.");
  await openCapture(p);
  await p.getByText("Un momento y sus palabras").waitFor();
  await p.getByRole("button", { name: "Dictar por escrito · solo demo" }).click();
  await p
    .getByLabel("Lo que vio, escrito · solo demo")
    .fill("El miércoles regó sola su planta y después revisó todas las del rincón.");
  await p.getByRole("button", { name: "Usar este dictado" }).click();
  await p.getByRole("button", { name: /^Grabar lo que dice/ }).click();
  await p.getByRole("button", { name: "Terminar sus palabras" }).waitFor();
  await p.waitForTimeout(1500);
  await p.getByRole("button", { name: "Terminar sus palabras" }).click();
  await p
    .getByTestId("dibujo")
    .setInputFiles({ name: "dibujo.png", mimeType: "image/png", buffer: photoPng });
  await p.getByLabel("Solo se ve su dibujo").check();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/e2e-early-years.png`, fullPage: true });
  const upload = p.waitForResponse((r) => r.url().endsWith("/docente/captura/subir"));
  await p.getByRole("button", { name: "Guardar el momento" }).click();
  const res = await upload;
  const body = await res.json();
  assert.equal(res.status(), 200, JSON.stringify(body));
  assert.equal(body.windowStatus, "capturado");
  await ey.close();
});

await step("microphone permission denied shows the designed state", async () => {
  const b2 = await chromium.launch({ args: ["--use-fake-device-for-media-stream"] });
  const c2 = await b2.newContext({ viewport: { width: 390, height: 844 } });
  // The browser answers the permission prompt with "Block" (what a teacher who tapped
  // "Bloquear" gets on Android Chrome).
  await c2.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
  });
  const p = await c2.newPage();
  await signIn(p, "Prof. Lucía M.");
  await openCapture(p);
  await p.getByRole("button", { name: "Ver toda la sección" }).click();
  await p.getByRole("button", { name: /^Gael H\./ }).click();
  await p.getByRole("button", { name: "Grabar un momento" }).click();
  await p.getByText("El micrófono está bloqueado.").waitFor();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/e2e-mic-denied.png`, fullPage: true });
  await b2.close();
});

await step("no uncaught errors in the browser", async () => {
  assert.deepEqual(errors, []);
});

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
