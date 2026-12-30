// Navigation end to end: every /dev persona reaches each of its areas; the staff nav lists
// every staff page with 44 px targets; families can reach Inicio, their thread and their
// account; /entrar points students to /clase. Run by `pnpm test:e2e`. Fictional seed only.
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
const errors = [];
await resetDemo(browser);

await step("/dev deep-links every persona to each of its areas", async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dev`);
  // The «Tres recorridos de Ascend» cards repeat personas; tests/e2e/ascend.e2e.mjs covers them.
  const forms = await page
    .locator('section:not(#ascend) > div > form:has(input[name="kind"])')
    .evaluateAll((fs) =>
      fs.map((f) => ({
        kind: f.querySelector('input[name="kind"]').value,
        id: f.querySelector('input[name="id"]').value,
        name: f.querySelector("span")?.textContent ?? "",
        areas: [...f.querySelectorAll('button[name="next"]')].map((b) => b.value),
      })),
    );
  await ctx.close();
  assert.ok(forms.length >= 16, `${forms.length} personas`);
  const roles = new Set();
  for (const f of forms) {
    assert.ok(f.areas.length > 0, `${f.name} has no area`);
    roles.add(f.kind);
    for (const area of f.areas) {
      const c = await browser.newContext();
      const p = await c.newPage();
      await p.goto(`${BASE}/dev`);
      const form = p
        .locator(`section:not(#ascend) > div > form:has(input[name="id"][value="${f.id}"])`)
        .first();
      const nav = p.waitForURL(
        (u) => !u.pathname.startsWith("/dev") || u.searchParams.has("no_entra"),
      );
      await form.locator(`button[name="next"][value="${area}"]`).click();
      await nav;
      if (new URL(p.url()).searchParams.has("no_entra")) {
        // Refused like a real sign-in (an unverified link): said on /dev, no session.
        assert.equal(f.name, "Pedro Ramos Vilca", `${f.name} was refused`);
        await p.getByText(/^No pudo entrar: /).waitFor();
        await c.close();
        continue;
      }
      // Follow the area's own guard to where the person really lands: the area itself, or
      // the consent step for a guardian who has not answered every authorisation yet.
      const r = await p.request.get(`${BASE}${area}`);
      const landed = new URL(r.url()).pathname;
      assert.equal(r.status(), 200, `${f.name} → ${area}: ${r.status()}`);
      assert.ok(
        landed === area ||
          (f.kind === "guardian" && landed === "/cuenta/autorizaciones") ||
          // The meals open on the family's first child.
          (area === "/almuerzos" && /^\/almuerzos\/[0-9a-f-]{36}$/.test(landed)),
        `${f.name} → ${area} landed on ${landed}`,
      );
      await c.close();
    }
  }
  assert.deepEqual([...roles].sort(), ["guardian", "staff", "student"]);
});

await step(
  "the staff nav lists every staff page, each reachable, each target at least 44 px",
  async () => {
    const { ctx, page } = await persona(browser, "Prof. Lucía M.", { viewport: DESKTOP });
    watchErrors(page, errors);
    await page.goto(`${BASE}/docente/captura`);
    const nav = page
      .getByRole("navigation")
      .filter({ has: page.getByRole("link", { name: "Revisión del viernes" }) });
    const links = await nav
      .getByRole("link")
      .evaluateAll((as) =>
        as.map((a) => ({ href: a.getAttribute("href"), h: a.getBoundingClientRect().height })),
      );
    const hrefs = links.map((l) => l.href);
    for (const href of [
      "/docente",
      "/docente/captura",
      "/docente/revision",
      "/docente/respuestas",
      "/docente/panel",
      "/docente/estudiantes",
    ])
      assert.ok(hrefs.includes(href), `${href} in the nav`);
    for (const l of links) assert.ok(l.h >= 44, `${l.href} is ${l.h} px tall`);
    for (const href of hrefs) {
      const r = await page.request.get(`${BASE}${href}`, { maxRedirects: 0 });
      assert.equal(r.status(), 200, href);
    }
    await ctx.close();
  },
);

await step(
  "the family dock is on every page, Cuenta included; the staff do not get it",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
    watchErrors(page, errors);
    for (const [path, label] of [
      ["/", "Inicio"],
      ["/horario", "Horario"],
      ["/calendario", "Calendario"],
      ["/comunicacion", "Mensajes"],
      ["/cuenta", "Cuenta"],
    ]) {
      await page.goto(`${BASE}${path}`);
      const dock = page.locator("[data-family-dock]");
      assert.equal(await dock.getByRole("link").count(), 5, path);
      assert.equal(await dock.locator('[aria-current="page"]').innerText(), label);
    }
    await ctx.close();
    const staff = await persona(browser, "Prof. Lucía M.", { viewport: PHONE });
    assert.ok((await staff.page.locator("[data-module-grid] a").count()) >= 11, "every module");
    await staff.page.goto(`${BASE}/cuenta`);
    assert.equal(await staff.page.locator("[data-family-dock]").count(), 0);
    await staff.ctx.close();
  },
);

await step(
  "on a phone the staff nav is a one-handed bottom bar: four jobs and «Más» with the rest",
  async () => {
    const { ctx, page } = await persona(browser, "Prof. Lucía M.", { viewport: PHONE });
    watchErrors(page, errors);
    assert.equal(new URL(page.url()).pathname, "/docente");
    const bar = page.locator("[data-staff-bar]");
    const inBar = await bar.getByRole("link").evaluateAll((as) =>
      as
        .filter((a) => a.getBoundingClientRect().height > 0)
        .map((a) => {
          const r = a.getBoundingClientRect();
          return { href: a.getAttribute("href"), h: r.height, bottom: r.bottom };
        }),
    );
    assert.deepEqual(
      inBar.map((l) => l.href),
      ["/docente", "/docente/asistencia", "/docente/captura", "/docente/revision"],
    );
    for (const l of inBar) {
      assert.ok(l.h >= 44, `${l.href} is ${l.h} px tall`);
      assert.ok(l.bottom > PHONE.height - 80, `${l.href} sits at the foot of the screen`);
    }
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert.equal(sideways, 0, "the bar never scrolls sideways");

    const more = bar.getByRole("button", { name: "Más" });
    assert.ok((await more.boundingBox()).height >= 44, "«Más» is at least 44 px");
    await more.click();
    const sheet = page.locator("[data-staff-more]");
    await sheet.waitFor();
    const rest = await sheet
      .getByRole("link")
      .evaluateAll((as) =>
        as.map((a) => ({ href: a.getAttribute("href"), h: a.getBoundingClientRect().height })),
      );
    for (const href of [
      "/docente/respuestas",
      "/docente/aprendizajes",
      "/docente/avisos",
      "/docente/mensajes",
      "/docente/agenda",
      "/docente/horario",
      "/docente/panel",
      "/docente/estudiantes",
      "/cuenta",
    ])
      assert.ok(
        rest.some((l) => l.href === href),
        `${href} under «Más»`,
      );
    for (const l of rest) assert.ok(l.h >= 44, `${l.href} is ${l.h} px tall`);
    await sheet.getByRole("link", { name: "Mi sección" }).click();
    await page.waitForURL((u) => u.pathname === "/docente/panel");
    await page.waitForFunction(() => !document.querySelector("[data-staff-more]:popover-open"));
    // The same item may sit in the wide row (hidden on a phone) and under «Más»: every
    // current mark points to the page that is open, and none of the four in the bar has it.
    const current = await page
      .locator('[data-staff-nav] a[aria-current="page"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    assert.ok(current.length >= 1, "a current item");
    assert.deepEqual([...new Set(current)], ["/docente/panel"]);
    // «Más» says that the page open is one of its own.
    assert.equal(await more.getAttribute("aria-current"), "page");
    await ctx.close();
  },
);

await step("no teacher screen scrolls sideways, from 320 to 1440 px", async () => {
  const { ctx, page } = await persona(browser, "Prof. Andrés T.", { viewport: PHONE });
  watchErrors(page, errors);
  const wide = [];
  for (const width of [320, 390, 600, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/docente",
      "/docente/asistencia",
      "/docente/captura",
      "/docente/aprendizajes",
      "/docente/avisos",
      "/docente/mensajes",
      "/docente/agenda",
      "/docente/horario",
      "/docente/panel",
    ]) {
      await page.goto(`${BASE}${path}`);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      if (over > 0) wide.push(`${path} at ${width} px: ${over} px sideways`);
    }
  }
  assert.deepEqual(wide, []);
  await ctx.close();
});

await step("a coordinator's nav joins the review area and the leadership area", async () => {
  const { ctx, page } = await persona(browser, "Prof. Rosa C.", { viewport: DESKTOP });
  await page.goto(`${BASE}/coordinacion`);
  await page.getByRole("link", { name: "Revisión del viernes" }).first().waitFor();
  await page.goto(`${BASE}/docente/revision`);
  await page.getByRole("link", { name: "Dirección" }).first().waitFor();
  await ctx.close();
});

await step(
  "a family reaches Inicio, a child's world, the year thread and its account",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
    watchErrors(page, errors);
    await page.goto(`${BASE}/`);
    await page.getByRole("link", { name: "Su cuenta y privacidad" }).click();
    await page.waitForURL(/\/cuenta$/);
    await page.getByRole("link", { name: "Paradise · Inicio" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    // Through a stage door into the child's world, where the year leads to the hilo.
    await page.locator("[data-doors] a.fp-door-link").first().click();
    await page.waitForURL(/\/espacios\//);
    await page
      .getByRole("link", { name: /^Ver los \d+ Momentos de este año$/ })
      .first()
      .click();
    await page.waitForURL(/\/hilo\//);
    await page.locator('main a[href^="/ventana/"]').first().click();
    await page.waitForURL(/\/ventana\//);
    await page.getByRole("link", { name: "Paradise · Inicio" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    await ctx.close();
  },
);

await step("/entrar points Global Secondary students to /clase", async () => {
  const ctx = await browser.newContext({ viewport: PHONE });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/entrar`);
  await page.getByRole("link", { name: "Entre con el código de su clase" }).click();
  await page.waitForURL(/\/clase$/);
  await ctx.close();
});

await step(
  "school photos: «Foto del colegio», optimised, never loaded on a phone hilo",
  async () => {
    // The sign-in pages carry the school's logo, never a photo.
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    for (const path of ["/entrar", "/entrar/familias", "/entrar/colegio", "/clase"]) {
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
      assert.equal(await page.locator("figure[data-school-photo]").count(), 0, path);
      const logo = page.locator("[data-logo-panel] img").first();
      assert.ok(await logo.evaluate((el) => el.naturalWidth > 0), `${path}: the logo loaded`);
    }
    await ctx.close();
    // The hilo: the stage photo heads the figures' column from 600 px; a phone never
    // downloads it.
    const fam = await persona(browser, "Rosa Torres", { viewport: PHONE });
    const requested = [];
    fam.page.on("request", (r) => {
      if (r.url().includes("photos%2Fweb")) requested.push(r.url());
    });
    await fam.page.goto(`${BASE}/`);
    const world = await fam.page
      .locator("[data-doors] a.fp-door-link")
      .first()
      .getAttribute("href");
    await fam.page.goto(`${BASE}${world}`);
    const hilo = await fam.page.locator('a[href^="/hilo/"]').first().getAttribute("href");
    await fam.page.goto(`${BASE}${hilo}`, { waitUntil: "networkidle" });
    assert.equal(await fam.page.locator("figure[data-school-photo]").isVisible(), false);
    assert.deepEqual(requested, [], "a phone does not download the hilo's school photo");
    await fam.page.setViewportSize(DESKTOP);
    const photo = fam.page.locator("figure[data-school-photo]");
    await photo.waitFor({ state: "visible" });
    await eventually(
      () => photo.locator("img").evaluate((el) => el.complete && el.naturalWidth > 0),
      {
        what: "the hilo's school photo to load on a wide screen",
      },
    );
    assert.match(await photo.locator("figcaption").innerText(), /^Foto del colegio · /i);
    await fam.ctx.close();
  },
);

await step("an unknown family URL is a real 404", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres");
  for (const path of [
    "/ventana/00000000-0000-4000-8000-000000000000",
    "/hilo/00000000-0000-4000-8000-000000000000",
    "/espacios/00000000-0000-4000-8000-000000000000",
    "/espacios/no-es-un-id",
    "/ventana/no-es-un-id",
  ]) {
    const r = await page.request.get(`${BASE}${path}`, { maxRedirects: 0 });
    assert.equal(r.status(), 404, path);
  }
  await ctx.close();
});

await step("no uncaught errors in the browser", async () => {
  assert.deepEqual(errors, []);
});

await browser.close();
finish();
