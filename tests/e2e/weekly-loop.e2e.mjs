// The weekly loop end to end (WEEKLY_WINDOW_SPEC §15), in a real browser against the real
// app in demo mode, moving the demo clock through week 13 of 2027:
//
//   Thursday   a teacher captures (demo dictation): one clean moment, one that names a
//              classmate, one sensitive; drafts arrive on their own (after() on upload).
//              A Global Secondary student writes and sends to the tutor.
//   Friday     tutors review: fix the flag, bulk-approve (flagged ones stay out), write the
//              hard week, approve the student's text. 4:00 p. m.: the delivery job runs.
//              The outbox has one message per guardian, siblings together, nothing unapproved.
//   Weekend    the guardian opens the link, sees the window open once, replies in text;
//              another family asks to talk about a hard week; the tutor's inbox shows both.
//   Also       guardian B cannot reach guardian A's window, media, thread or reply by URL
//              (real 404s); revoking image consent removes the photo; leadership counts
//              move and show no content; the window page stays under 300 KB before the photo.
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
  resetDemo,
  runJob,
  SHOTS,
  step,
  travel,
  watchErrors,
} from "./lib.mjs";

const THU = "Jueves 10:00";
const FRI_REVIEW = "Viernes 12:00";
const FRI_SEND = "Viernes 4:00";
const SAT = "Sábado 9:00";
const MISSING = "00000000-0000-4000-8000-000000000000";

const TEXT = {
  fabian:
    "El martes Fabián midió el largo del patio con pasos y anotó cada medida en una tabla para compararlas con su grupo.",
  renata:
    "El miércoles Renata explicó a Valentina cómo dividir una pizza en ocho partes iguales usando una regla.",
  renataFixed:
    "El miércoles Renata explicó a su grupo cómo dividir una pizza en ocho partes iguales usando una regla.",
  gabriel:
    "Gabriel estuvo muy callado toda la semana. Su mamá nos contó que sus papás se separaron.",
  mateo:
    "El miércoles presenté mi proyecto de reciclaje al jurado y respondí dos preguntas sobre los costos sin leer mis notas.",
  reply: "Gracias por contarnos. En casa también midió la sala con pasos y nos explicó la tabla.",
};

const browser = await chromium.launch();
const errors = [];
await resetDemo(browser);

/** The number shown for a measure of the opening of /direccion, by the start of its label. */
async function figure(page, label) {
  return page.evaluate((l) => {
    for (const m of document.querySelectorAll("main [data-measure]")) {
      if ((m.getAttribute("data-measure") ?? "").startsWith(l))
        return m.querySelector("[data-measure-value]")?.textContent?.trim() ?? null;
    }
    return null;
  }, label);
}

/** The review list row (desktop) for a student, by short name. */
const row = (page, shortName) => page.locator('button[id^="row-"]', { hasText: shortName });
const rowState = async (page, shortName) =>
  (await row(page, shortName).locator("span.type-record").last().innerText()).trim().toLowerCase();

async function openReview(page) {
  await page.goto(`${BASE}/docente/revision`);
  await page.getByRole("list", { name: "Momentos de la semana" }).waitFor();
}

/** Capture a moment by demo dictation for one student on the capture screen. */
async function dictate(page, shortName, text) {
  await page.getByRole("button", { name: new RegExp(`^${shortName.replace(".", "\\.")}`) }).click();
  await page.getByRole("button", { name: "Dictar por escrito · solo demo" }).first().click();
  await page.locator("#dictado").fill(text);
  await page.getByRole("button", { name: "Usar este dictado" }).click();
  const upload = page.waitForResponse((r) => r.url().endsWith("/docente/captura/subir"));
  await page.getByRole("button", { name: "Guardar el momento" }).click();
  const response = await upload;
  const body = await response.json();
  assert.equal(response.status(), 200, JSON.stringify(body));
  assert.equal(body.ok, true);
  return body;
}

// ── Leadership before the week's captures ──────────────────────────────────────────────
const teresa = await persona(browser, "Prof. Teresa N.", { at: THU, viewport: DESKTOP });
let momentsBefore = 0;
await step("leadership sees this week's moments counted, before the captures", async () => {
  await teresa.page.goto(`${BASE}/direccion?semana=13`);
  const v = await figure(teresa.page, "Estudiantes con un momento registrado");
  assert.match(v ?? "", /^\d+ de \d+$/);
  momentsBefore = Number(v.split(" ")[0]);
});

// ── Thursday: captures ─────────────────────────────────────────────────────────────────
const andres = await persona(browser, "Prof. Andrés T.", { at: THU, area: "Captura" });
watchErrors(andres.page, errors);
await step(
  "a teacher captures by dictation; the moment is saved and drafted on its own",
  async () => {
    await andres.page
      .getByRole("navigation", { name: "Secciones" })
      .getByRole("link", { name: "4.º B" })
      .click();
    await andres.page.waitForURL(/seccion=/);
    await andres.page.waitForSelector("[data-capture-screen]");
    const body = await dictate(andres.page, "Fabián C.", TEXT.fabian);
    assert.equal(body.duplicate, false);
  },
);
await step(
  "a capture that names another student is saved too (the check flags it later)",
  async () => {
    await dictate(andres.page, "Renata C.", TEXT.renata);
  },
);
if (SHOTS) await andres.page.screenshot({ path: `${SHOTS}/loop-capture.png`, fullPage: true });

const carla = await persona(browser, "Miss Carla V.", { at: THU, area: "Captura" });
watchErrors(carla.page, errors);
await step("a sensitive capture is saved and gets no automatic draft", async () => {
  await carla.page.waitForSelector("[data-capture-screen]");
  await dictate(carla.page, "Gabriel", TEXT.gabriel);
});

await step("leadership counts move with the captures", async () => {
  await teresa.page.reload();
  const v = await figure(teresa.page, "Estudiantes con un momento registrado");
  assert.ok(Number(v.split(" ")[0]) >= momentsBefore + 2, `${momentsBefore} → ${v}`);
});

// ── Thursday: a Global Secondary student writes ────────────────────────────────────────
const mateo = await persona(browser, "student:mateo", { at: THU });
watchErrors(mateo.page, errors);
await step("a Global Secondary student rewrites the moment and sends it to the tutor", async () => {
  const p = mateo.page;
  await p.goto(`${BASE}/estudiante?editar=1`);
  await p.getByLabel(/Su momento/).fill(TEXT.mateo);
  await p.locator("label", { hasText: "Mié 26 may" }).click();
  await p.getByRole("button", { name: "Enviar los cambios" }).click();
  await p.getByText("Lo tiene su tutoría.").waitFor({ timeout: 20_000 });
  await p.goto(`${BASE}/estudiante`);
  await p.getByText(TEXT.mateo).first().waitFor();
});

// ── Friday: review ─────────────────────────────────────────────────────────────────────
const lucia = await persona(browser, "Prof. Lucía M.", {
  at: FRI_REVIEW,
  area: "Revisión",
  viewport: DESKTOP,
});
watchErrors(lucia.page, errors);

await step("the clean capture arrives as a draft that passes the checks", async () => {
  await eventually(
    async () => {
      await openReview(lucia.page);
      return (await rowState(lucia.page, "Fabián C.")) === "listo";
    },
    { what: "Fabián's draft to be Lista" },
  );
});

await step("the capture naming a classmate is flagged «Solo este estudiante»", async () => {
  assert.equal(await rowState(lucia.page, "Renata C."), "por revisar");
  await row(lucia.page, "Renata C.").click();
  await lucia.page.getByText("Solo este estudiante").first().waitFor();
});

await step("the sensitive capture went down the hard-week path, with no draft", async () => {
  await openReview(carla.page);
  await travel(carla.page, FRI_REVIEW);
  await openReview(carla.page);
  assert.equal(await rowState(carla.page, "Gabriel"), "lo escribe usted");
  const listText = await carla.page
    .getByRole("list", { name: "Momentos de la semana" })
    .innerText();
  assert.ok(!listText.includes("separaron"), "the sensitive words must not appear as a draft");
});

await step("the tutor fixes the flag; the window is checked again and passes", async () => {
  const p = lucia.page;
  await row(p, "Renata C.").click();
  await p.getByRole("button", { name: "Editar el texto" }).click();
  const form = p.getByRole("form", { name: "Editar el Momento de Renata" });
  await form.locator("textarea").first().fill(TEXT.renataFixed);
  await form.getByRole("button", { name: "Guardar y revisar de nuevo" }).click();
  await eventually(
    async () => {
      await openReview(p);
      return (await rowState(p, "Renata C.")) === "listo";
    },
    { what: "Renata to pass after the edit" },
  );
});

let bulkCount = 0;
await step("bulk approval takes the ones that pass and leaves the flagged ones out", async () => {
  const p = lucia.page;
  const flaggedBefore = ["Samuel T.", "Camila R."];
  for (const s of flaggedBefore) assert.equal(await rowState(p, s), "por revisar", s);
  const bulk = p.getByRole("button", { name: /^Aprobar (los \d+ que pasan|el que pasa)$/ });
  const label = await bulk.innerText();
  bulkCount = Number(label.match(/\d+/)?.[0] ?? 1);
  await bulk.click();
  await eventually(async () => (await rowState(p, "Renata C.")) === "aprobado", {
    what: "approval to land",
  });
  await openReview(p);
  for (const s of ["Fabián C.", "Renata C.", "Valentina Q."])
    assert.equal(await rowState(p, s), "aprobado", s);
  for (const s of flaggedBefore) assert.equal(await rowState(p, s), "por revisar", s);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/loop-review.png`, fullPage: true });
});

await step("the tutor writes the hard week by hand and approves it", async () => {
  const p = lucia.page;
  await row(p, "Bruno M.").click();
  const form = p.getByRole("form", { name: "Semana difícil de Bruno" });
  const fields = form.locator("textarea");
  await fields
    .nth(0)
    .fill("Esta semana a Bruno le costó concentrarse y estuvo más callado de lo habitual.");
  await fields.nth(2).fill("Le dimos más tiempo en las tareas y trabajó al lado de su tutora.");
  await fields.nth(3).fill("Conversar con ustedes esta semana para acompañarlo juntos.");
  await fields.nth(4).fill("¿Qué fue lo que más disfrutó hacer esta semana?");
  await form.getByRole("button", { name: "Guardar el Momento" }).click();
  await p.getByRole("button", { name: "Aprobar este Momento" }).click();
  await eventually(
    async () => {
      await openReview(p);
      return (await rowState(p, "Bruno M.")) === "aprobado";
    },
    { what: "the hard week to be approved" },
  );
});

await step(
  "Early Years: the sweep drafts the waiting capture; bulk approval leaves the hard week out",
  async () => {
    const p = carla.page;
    assert.equal(await runJob(p, "redactar-capturas"), "succeeded");
    await openReview(p);
    assert.equal(await rowState(p, "Thiago"), "listo");
    await p.getByRole("button", { name: /^Aprobar (los \d+ que pasan|el que pasa)$/ }).click();
    await eventually(async () => (await rowState(p, "Thiago")) === "aprobado", {
      what: "Thiago approved",
    });
    assert.equal(await rowState(p, "Gabriel"), "lo escribe usted");
  },
);

const diego = await persona(browser, "Prof. Diego R.", {
  at: FRI_REVIEW,
  area: "Revisión",
  viewport: DESKTOP,
});
watchErrors(diego.page, errors);
await step("the tutor approves the student's own text", async () => {
  const p = diego.page;
  await eventually(
    async () => {
      await openReview(p);
      return (await rowState(p, "Mateo Q.")) === "listo";
    },
    { what: "Mateo's text to pass the checks" },
  );
  await row(p, "Mateo Q.").click();
  await p.getByText("Lo escribió Mateo").waitFor();
  await p.getByRole("button", { name: "Aprobar este Momento" }).click();
  await eventually(async () => (await rowState(p, "Mateo Q.")) === "aprobado", {
    what: "Mateo approved",
  });
});

// ── Friday 4:00 p. m.: delivery ────────────────────────────────────────────────────────
/** Every outbox message as { channel, template, to, text, link }. */
async function outbox(page) {
  await page.goto(`${BASE}/dev/outbox`);
  return page.locator("main > section").evaluateAll((sections) =>
    sections.map((s) => {
      const head = s.querySelector("p, div")?.textContent ?? "";
      const [channel, template, to] = head.split(" · ").map((x) => x.trim());
      const link = s.querySelector('a[href^="/e/"], a[href^="/"]')?.getAttribute("href") ?? null;
      return { channel, template, to, text: s.textContent ?? "", link };
    }),
  );
}

let rosaLink = null;
await step("the 4:00 p. m. job sends one message per guardian, siblings together", async () => {
  const p = lucia.page;
  await travel(p, FRI_SEND);
  assert.equal(await runJob(p, "entregar-ventanas"), "succeeded");
  const all = await outbox(p);
  const windows = all.filter((m) => m.template === "ventana_lista");
  assert.ok(windows.length >= bulkCount, `${windows.length} window messages`);
  const rosa = windows.filter((m) => m.to === "+51900000101");
  assert.equal(rosa.length, 1, "Rosa Torres gets exactly one message");
  for (const name of ["Valentina", "Mateo", "Thiago"]) assert.ok(rosa[0].text.includes(name), name);
  const perAddress = new Map();
  for (const m of windows)
    perAddress.set(`${m.channel}:${m.to}`, (perAddress.get(`${m.channel}:${m.to}`) ?? 0) + 1);
  for (const [to, n] of perAddress) assert.equal(n, 1, `one message to ${to}`);
  rosaLink = rosa[0].link;
  assert.match(rosaLink ?? "", /^\/e\//);
});

await step("an unapproved window is never delivered", async () => {
  const all = await outbox(lucia.page);
  const windows = all.filter((m) => m.template === "ventana_lista");
  for (const name of ["Samuel", "Camila", "Lucas", "Gabriel", "Nicolás"])
    assert.ok(!windows.some((m) => m.text.includes(name)), `${name} must not be delivered`);
  // Milagros Huamán's only child this week (Camila) is flagged: no message to her.
  assert.ok(!windows.some((m) => m.to === "+51900000201"));
});

await step("the hard-week notice to the tutor carries no content", async () => {
  const all = await outbox(lucia.page);
  const notice = all.find((m) => m.template === "aviso_semana_dificil");
  assert.ok(notice, "a notice was sent");
  assert.ok(!notice.text.includes("separaron") && !notice.text.includes("Gabriel"));
});

await step("running the delivery job again at the same moment does nothing", async () => {
  const before = (await outbox(lucia.page)).length;
  assert.equal(await runJob(lucia.page, "entregar-ventanas"), "skipped");
  assert.equal((await outbox(lucia.page)).length, before);
});

// ── The family ─────────────────────────────────────────────────────────────────────────
const rosaCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const rosa = await rosaCtx.newPage();
watchErrors(rosa, errors);
let valentinaW13 = null;
let valentinaId = null;

await step("the guardian opens the WhatsApp link and sees all three windows", async () => {
  await travel(rosa, FRI_SEND);
  await rosa.goto(`${BASE}${rosaLink}`);
  await rosa.getByRole("button", { name: "Ver los Momentos" }).click();
  await rosa.waitForURL((u) => u.pathname === "/");
  for (const name of ["Valentina", "Mateo", "Thiago"])
    await rosa
      .getByRole("link", { name: new RegExp(`Momento de ${name}`) })
      .first()
      .waitFor();
});

await step("the window shows the approved text; replying in text reaches the tutor", async () => {
  await rosa
    .getByRole("link", { name: /Momento de Valentina/ })
    .first()
    .click();
  await rosa.waitForURL(/\/ventana\/[0-9a-f-]{36}$/);
  valentinaW13 = new URL(rosa.url()).pathname.split("/")[2];
  const thread = rosa
    .getByRole("link", { name: /Ver (el hilo de Valentina|los \d+ Momentos)/ })
    .first();
  valentinaId = (await thread.getAttribute("href")).split("/")[2];
  await rosa.goto(`${BASE}/ventana/${valentinaW13}/responder`);
  // The page streams (loading state first on a network database): wait for the recorder
  // before deciding whether the text box is already open.
  const write = rosa.getByRole("button", { name: "Prefiero escribir" });
  await write.or(rosa.locator("#respuesta")).first().waitFor();
  if (await write.isVisible()) await write.click();
  await rosa.locator("#respuesta").fill(TEXT.reply);
  await rosa.getByRole("button", { name: "Revisar antes de enviar" }).click();
  await rosa.getByRole("button", { name: /^Enviar a / }).click();
  await rosa.getByRole("heading", { name: "Recibido." }).waitFor();
});

await step("the student's own text reaches the family (V05)", async () => {
  await rosa.goto(`${BASE}/`);
  await rosa
    .getByRole("link", { name: /Momento de Mateo/ })
    .first()
    .click();
  await rosa.waitForURL(/\/ventana\//);
  await rosa.getByText(TEXT.mateo).first().waitFor();
});

let photoSrc = null;
let photoWindow = null;
await step(
  "an archive window with a photo renders open; the page stays under 300 KB before the photo",
  async () => {
    await rosa.goto(`${BASE}/hilo/${valentinaId}`);
    const links = await rosa
      .locator('main a[href^="/ventana/"]')
      .evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
    for (const href of links) {
      const probe = await fetchAs(rosa, href);
      if (probe.body.includes("/medio/foto")) {
        photoWindow = href;
        break;
      }
    }
    assert.ok(photoWindow, "a past window of Valentina has a photo");
    // Week 13 has been delivered, so the photo window (week 12) is an archive window.
    // A fresh browser (empty cache) with the same session: what a family downloads on 4G.
    const cold = await browser.newContext({
      viewport: { width: 390, height: 844 },
      storageState: await rosaCtx.storageState(),
    });
    const page = await cold.newPage();
    const sizes = [];
    page.on("requestfinished", (req) => {
      if (new URL(req.url()).pathname.includes("/medio/")) return;
      sizes.push(
        req
          .sizes()
          .then((s) => {
            const n = s.responseBodySize + s.responseHeadersSize;
            if (process.env.E2E_WEIGHTS)
              console.log(`     ${String(n).padStart(7)} ${req.url().replace(BASE, "")}`);
            return n;
          })
          .catch(() => 0),
      );
    });
    await page.goto(`${BASE}${photoWindow}`, { waitUntil: "networkidle" });
    const bytes = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
    const hero = page.locator(".fp-window");
    await hero.waitFor();
    assert.equal(await hero.getAttribute("data-open"), "true", "archive: rendered open");
    assert.equal(
      await hero.evaluate((el) => el.getAnimations({ subtree: true }).length),
      0,
      "archive: nothing animates",
    );
    photoSrc = await hero.locator("img").getAttribute("src");
    console.log(`     window page before the photo: ${(bytes / 1024).toFixed(0)} KB`);
    assert.ok(bytes < 300 * 1024, `${bytes} bytes`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/loop-window.png`, fullPage: true });
    await cold.close();
  },
);

await step(
  "a newest window waits for its photo, then the shutters open once per browser (gallery V01)",
  async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const html = await (await page.request.get(`${BASE}/dev/galeria`)).text();
    assert.ok(html.includes('data-wait="true"'), "the window arrives holding still");
    await page.goto(`${BASE}/dev/galeria`, { waitUntil: "networkidle" });
    const hero = page.locator(".fp-window").first();
    await hero.waitFor();
    assert.equal(await hero.getAttribute("data-wait"), null, "released once the photo decoded");
    assert.equal(await hero.getAttribute("data-open"), null, "first visit: the shutters play");
    await page.reload({ waitUntil: "networkidle" });
    await hero.waitFor();
    assert.equal(await hero.getAttribute("data-open"), "true", "second visit: already open");
    await ctx.close();
  },
);

// ── Another family ─────────────────────────────────────────────────────────────────────
const carmen = await persona(browser, "Carmen Paredes", { at: FRI_SEND });
watchErrors(carmen.page, errors);
await step(
  "guardian B cannot open guardian A's window, media, thread or reply by URL",
  async () => {
    const p = carmen.page;
    const probes = [
      `/ventana/${valentinaW13}`,
      `/ventana/${valentinaW13}/responder`,
      `/hilo/${valentinaId}`,
      photoSrc,
      `/ventana/${MISSING}`,
    ];
    for (const path of probes) {
      const r = await fetchAs(p, path);
      assert.equal(r.status, 404, `${path} → ${r.status}`);
      assert.ok(!r.body.includes("Valentina"), `${path} leaks a name`);
    }
    const post = await p.request.post(`${BASE}/ventana/${valentinaW13}/responder/enviar`, {
      headers: { origin: BASE },
      multipart: { kind: "texto", text: "No debería llegar." },
    });
    assert.notEqual(post.status(), 201);
    assert.equal((await post.json()).ok, false);
  },
);

await step(
  "a family asks to talk about a hard week; the tutor's inbox shows it first",
  async () => {
    const p = carmen.page;
    await p.goto(`${BASE}/`);
    await p
      .getByRole("link", { name: /Momento de Bruno/ })
      .first()
      .click();
    await p.getByRole("heading", { name: "Esta semana le costó." }).waitFor();
    await p.getByRole("button", { name: /^(Hablar con su|Pedir una conversación)/ }).click();
    await p.getByText("Pedido enviado.").waitFor();
  },
);

// ── The tutor's inbox ──────────────────────────────────────────────────────────────────
await step(
  "the tutor's inbox shows the reply and the request; the tutor acknowledges both",
  async () => {
    const p = lucia.page;
    await travel(p, SAT);
    await p.goto(`${BASE}/docente/respuestas`);
    const talk = p.locator("li", { hasText: "Bruno" }).filter({ hasText: "Pide hablar con usted" });
    await talk.getByText("Semana difícil").waitFor();
    await talk.getByRole("button", { name: "Ya lo atiendo" }).click();
    await p
      .locator("li", { hasText: "Bruno" })
      .getByText(/^Atendida ·/)
      .waitFor();
    const reply = p.locator("li", { hasText: TEXT.reply });
    await reply.getByRole("button", { name: "Marcar como leída" }).click();
    await p
      .locator("li", { hasText: TEXT.reply })
      .getByText(/^Leída ·/)
      .waitFor();
  },
);

// ── Consent ────────────────────────────────────────────────────────────────────────────
await step("revoking image consent removes the photo from the window and its URL", async () => {
  await rosa.goto(`${BASE}/cuenta/autorizaciones`);
  await rosa
    .locator('section:has(#k-imagen) fieldset, [aria-labelledby="k-imagen"] fieldset')
    .filter({ hasText: "Valentina" })
    .getByLabel("No autorizo")
    .check();
  await rosa.getByRole("button", { name: "Guardar mis respuestas" }).click();
  await rosa.waitForURL(
    (u) => !u.pathname.startsWith("/cuenta/autorizaciones") || u.search.includes("ok"),
  );
  await rosa.goto(`${BASE}${photoWindow}`);
  await rosa.getByRole("main").waitFor();
  assert.equal(await rosa.locator(".fp-window img").count(), 0, "no photo after revoking");
  assert.equal((await fetchAs(rosa, photoSrc)).status, 404, "the signed photo URL is dead");
});

// ── Leadership after the week ──────────────────────────────────────────────────────────
await step("leadership counts move after delivery and replies, and show no content", async () => {
  const p = teresa.page;
  await travel(p, SAT);
  await p.goto(`${BASE}/direccion?semana=13`);
  const coverage = await figure(p, "Estudiantes que recibieron su Momento");
  assert.match(coverage ?? "", /^\d+ de \d+$/);
  assert.ok(Number(coverage.split(" ")[0]) > 0);
  // Whole numbers with their whole («6 de 150»), never a percentage.
  const replied = await figure(p, "Momentos con respuesta de la familia");
  assert.match(replied ?? "", /^\d+ de \d+$/);
  assert.ok(Number(replied.split(" ")[0]) >= 1);
  // The windows that can be replied to are the windows delivered: the same whole.
  assert.equal(
    replied.split(" ")[2],
    (await figure(p, "Momentos abiertos antes del lunes")).split(" ")[2],
  );
  const text = await p.getByRole("main").innerText();
  assert.ok(!/\d\s?%/.test(text), "leadership reads whole numbers, never a percentage");
  for (const secret of [
    TEXT.reply,
    TEXT.fabian,
    TEXT.mateo,
    "separaron",
    "Rosa Torres",
    "Valentina",
  ])
    assert.ok(!text.includes(secret), `leadership must not see «${secret.slice(0, 30)}»`);
});

await step("no uncaught errors in the browser", async () => {
  assert.deepEqual(errors, []);
});

await browser.close();
finish();
