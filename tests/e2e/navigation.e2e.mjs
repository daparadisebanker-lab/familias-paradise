// Navigation end to end: every /dev persona reaches each of its areas; the staff nav lists
// every staff page with 44 px targets; families can reach Inicio, their thread and their
// account; /entrar points students to /clase. Run by `pnpm test:e2e`. Fictional seed only.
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
        landed === area || (f.kind === "guardian" && landed === "/cuenta/autorizaciones"),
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

await step("a coordinator's nav joins the review area and the leadership area", async () => {
  const { ctx, page } = await persona(browser, "Prof. Rosa C.", { viewport: DESKTOP });
  await page.goto(`${BASE}/direccion`);
  await page.getByRole("link", { name: "Revisión del viernes" }).first().waitFor();
  await page.goto(`${BASE}/docente/revision`);
  await page.getByRole("link", { name: "Dirección" }).first().waitFor();
  await ctx.close();
});

await step("a family reaches Inicio, the year thread and its account from any page", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE });
  watchErrors(page, errors);
  await page.goto(`${BASE}/`);
  await page.getByRole("link", { name: "Su cuenta y privacidad" }).click();
  await page.waitForURL(/\/cuenta$/);
  await page.getByRole("link", { name: "Paradise · Inicio" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  await page
    .getByRole("link", { name: /^Ver las \d+ ventanas de este año$/ })
    .first()
    .click();
  await page.waitForURL(/\/hilo\//);
  await page.locator('main a[href^="/ventana/"]').first().click();
  await page.waitForURL(/\/ventana\//);
  await page.getByRole("link", { name: "Paradise · Inicio" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  await ctx.close();
});

await step("/entrar points Global Secondary students to /clase", async () => {
  const ctx = await browser.newContext({ viewport: PHONE });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/entrar`);
  await page.getByRole("link", { name: "Entre con el código de su clase" }).click();
  await page.waitForURL(/\/clase$/);
  await ctx.close();
});

await step("an unknown family URL is a real 404", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres");
  for (const path of [
    "/ventana/00000000-0000-4000-8000-000000000000",
    "/hilo/00000000-0000-4000-8000-000000000000",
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
