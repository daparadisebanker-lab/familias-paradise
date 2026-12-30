// Accessibility end to end (WCAG 2.1 AA): every area of every role, on a phone, with
// reduced motion. Per page: axe-core finds nothing (when axe-core is installed: it comes
// with eslint-config-next, so it is already in the lockfile and not a new dependency),
// html lang is es-PE, one h1 and one main, controls are at least 44 px tall, nothing scrolls
// sideways at 320 px, and on screens with a navigation bar the first Tab stop is the skip
// link. Run by `pnpm test:e2e`. Fictional seed only.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { assert, BASE, chromium, finish, persona, PHONE, resetDemo, step } from "./lib.mjs";

const pnpmStore = join(process.cwd(), "node_modules", ".pnpm");
const axeDir = readdirSync(pnpmStore).find((d) => d.startsWith("axe-core@"));
const AXE = axeDir
  ? readFileSync(join(pnpmStore, axeDir, "node_modules", "axe-core", "axe.min.js"), "utf8")
  : null;
if (!AXE) console.log("note: axe-core is not installed; running the manual checks only");

const browser = await chromium.launch();
await resetDemo(browser);

const NARROW = { width: 320, height: 640 };
const MOTION = { reducedMotion: "reduce" };

/** Every check for the page that is open now. Returns a list of problems (empty = pass). */
async function audit(page, { skipLink = false } = {}) {
  const problems = [];
  if (AXE) {
    await page.addScriptTag({ content: AXE });
    const violations = await page.evaluate(async () => {
      const r = await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      });
      return r.violations.map(
        (v) =>
          `${v.id}: ${v.nodes
            .map((n) => n.target.join(" "))
            .slice(0, 3)
            .join(", ")}`,
      );
    });
    problems.push(...violations.map((v) => `axe ${v}`));
  }
  const manual = await page.evaluate(() => {
    const out = [];
    if (document.documentElement.lang !== "es-PE")
      out.push(`lang=${document.documentElement.lang}`);
    const h1 = document.querySelectorAll("h1").length;
    if (h1 !== 1) out.push(`${h1} h1`);
    const main = document.querySelectorAll("main").length;
    if (main !== 1) out.push(`${main} main`);
    const controls = document.querySelectorAll(
      "a[href], button, input:not([type=hidden]), select, textarea, summary",
    );
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width === 0 || s.visibility === "hidden" || el.tabIndex < 0) continue;
      // Visually hidden until focused (the skip link): measured below, when it has focus.
      if (r.width <= 1 && r.height <= 1) continue;
      // Links inside running text are exempt (WCAG 2.5.8 inline exception).
      if (el.tagName === "A" && s.display === "inline") continue;
      // A checkbox or radio is measured by its label.
      const label = (el.type === "checkbox" || el.type === "radio") && el.closest("label");
      const h = label ? label.getBoundingClientRect().height : r.height;
      if (h < 44) {
        const name = (el.getAttribute("aria-label") || el.textContent || el.name || "").trim();
        out.push(`target ${el.tagName.toLowerCase()} «${name.slice(0, 30)}» ${Math.round(h)} px`);
      }
    }
    return out;
  });
  problems.push(...manual);
  if (skipLink) {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("Tab");
    const first = await page.evaluate(() => document.activeElement?.textContent?.trim());
    if (first !== "Saltar al contenido") problems.push(`first Tab stop is «${first}»`);
    const h = await page.evaluate(() => document.activeElement?.getBoundingClientRect().height);
    if (!(h >= 44)) problems.push(`skip link is ${h} px tall when focused`);
    // It moves focus to the content, past the navigation.
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => location.hash === "#contenido");
    const landed = await page.evaluate(() => document.activeElement?.id);
    if (landed !== "contenido") problems.push(`after the skip link, focus is on «${landed}»`);
  }
  return problems;
}

/** Same page at 320 px: no horizontal scroll (WCAG 1.4.10). */
async function reflows(ctxOptions, path) {
  const ctx = await browser.newContext({ ...ctxOptions, viewport: NARROW, ...MOTION });
  const page = await ctx.newPage();
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  await ctx.close();
  return wide <= 320 ? [] : [`${path} is ${wide} px wide at 320 px`];
}

async function checkAreas(who, paths, { skipLink = false, at } = {}) {
  const { ctx, page } = await persona(browser, who, { viewport: PHONE, at, ...MOTION });
  const problems = [];
  for (const path of paths) {
    const resolved = typeof path === "function" ? await path(page) : path;
    await page.goto(`${BASE}${resolved}`, { waitUntil: "networkidle" });
    for (const p of await audit(page, { skipLink })) problems.push(`${resolved}: ${p}`);
    const state = await ctx.storageState();
    problems.push(...(await reflows({ storageState: state }, resolved)));
  }
  await ctx.close();
  assert.deepEqual(problems, []);
}

/** The href of the n-th stage door on Inicio (a child's world, /espacios/[id]). */
const door = (n) => async (page) => {
  await page.goto(`${BASE}/`);
  const href = await page.locator("[data-doors] a.fp-door-link").nth(n).getAttribute("href");
  assert.ok(href, `door ${n} on Inicio`);
  return href;
};

/** The first link to `prefix` on Inicio, or else inside the first child's world that has one. */
const firstLink = (prefix) => async (page) => {
  await page.goto(`${BASE}/`);
  const home = page.locator(`main a[href^="${prefix}"]`).first();
  if (await home.count()) return home.getAttribute("href");
  const worlds = await page
    .locator("[data-doors] a.fp-door-link")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  for (const world of worlds) {
    await page.goto(`${BASE}${world}`);
    const link = page.locator(`main a[href^="${prefix}"]`).first();
    if (await link.count()) return link.getAttribute("href");
  }
  throw new Error(`no link to ${prefix} on Inicio or in a child's world`);
};

await step("family pages pass (Inicio, a window, the reply, the thread, the account)", () =>
  checkAreas("Rosa Torres", [
    "/",
    firstLink("/ventana/"),
    async (page) => `${await firstLink("/ventana/")(page)}/responder`,
    firstLink("/hilo/"),
    "/almuerzos",
    async (page) => (await firstLink("/hilo/")(page)).replace("/hilo/", "/aprendizajes/"),
    "/cuenta",
    "/cuenta/autorizaciones",
  ]),
);

await step("each child's world passes (Global Secondary, Global Primary, Early Years)", () =>
  checkAreas("Rosa Torres", [door(0), door(1), door(2)]),
);

/** Every page of the n-th child's world: its spaces of one child, the hilo, Ascend or Futuro. */
const worldPages = (n) =>
  ["bienestar", "aprendizajes", "mapa", "resumen", "hilo", "futuro"].map(
    (space) => async (page) => {
      const world = await door(n)(page);
      if (space !== "futuro") return world.replace("/espacios/", `/${space}/`);
      await page.goto(`${BASE}${world}`);
      return page.locator('[data-space="futuro"] a.fp-panel-link').getAttribute("href");
    },
  );

await step("every space of one child passes inside each world (AA on night, red, jade)", () =>
  checkAreas("Rosa Torres", [...worldPages(0), ...worldPages(1), ...worldPages(2)]),
);

await step("the family's espacios pass (each space page, and Futuro before Global Secondary)", () =>
  checkAreas("Rosa Torres", [
    firstLink("/bienestar/"),
    firstLink("/mapa/"),
    firstLink("/resumen/"),
    "/comunicacion",
    "/ruta",
    "/comunidad",
    async (page) => {
      // The Futuro of a child before Global Secondary (Valentina or Thiago).
      await page.goto(`${BASE}/`);
      const worlds = await page
        .locator("[data-doors] a.fp-door-link")
        .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      for (const world of worlds) {
        await page.goto(`${BASE}${world}`);
        const href = await page
          .locator('[data-space="futuro"] a.fp-panel-link')
          .getAttribute("href");
        if (href?.startsWith("/futuro/")) return href;
      }
      throw new Error("no child before Global Secondary");
    },
  ]),
);

await step("a hard week passes (one door, one world)", () =>
  checkAreas("Carmen Paredes", ["/", firstLink("/ventana/"), door(0)]),
);

await step("teacher pages pass, with a skip link first", () =>
  checkAreas(
    "Prof. Lucía M.",
    [
      "/docente",
      "/docente/captura",
      "/docente/revision",
      "/docente/respuestas",
      "/docente/panel",
      "/docente/estudiantes",
      "/docente/asistencia",
      "/docente/aprendizajes",
      "/docente/avisos",
    ],
    { skipLink: true },
  ),
);

/** The first link `sel` finds on `from`. */
const linkOn = (from, sel) => async (page) => {
  await page.goto(`${BASE}${from}`);
  return page.locator(sel).first().getAttribute("href");
};

await step("the administration pages pass: family, teacher, coordinator, leadership", async () => {
  await checkAreas("Rosa Torres", [
    "/horario",
    "/comunicacion/nueva",
    linkOn("/", "[data-line=mensaje] a"),
  ]);
  await checkAreas(
    "Prof. Lucía M.",
    [
      "/docente/mensajes",
      "/docente/mensajes/nuevo",
      linkOn("/docente/mensajes", "[data-conversation]"),
      "/docente/agenda",
      "/docente/horario",
      linkOn("/docente/horario", "[data-timetable-sections] a"),
    ],
    { skipLink: true },
  );
  await checkAreas("Prof. Teresa N.", ["/direccion/comunicados"], { skipLink: true });
});

/** The first student of the section's telar: the year of one student, opened. */
const firstStudent = async (page) => {
  await page.goto(`${BASE}/docente/panel`);
  const href = await page
    .locator('main a[href^="/docente/estudiante/"]')
    .first()
    .getAttribute("href");
  assert.ok(href, "a student link on the telar");
  return href.split("#")[0];
};

// The portal in each stage's frame (DESIGN_GUIDE «Portal docente»): the week, the review
// with the family's own world as its preview (Friday at noon), and the stage's own pages.
await step("the portal passes in the Global Secondary frame (Diego, Friday at noon)", () =>
  checkAreas(
    "Prof. Diego R.",
    [
      "/docente",
      "/docente/revision",
      "/docente/ascend",
      "/docente/estudiantes",
      "/docente/respuestas",
      firstStudent,
    ],
    { skipLink: true, at: "Viernes 12:00" },
  ),
);

await step("the portal passes in the Early Years frame (Carla, Friday at noon)", () =>
  checkAreas("Miss Carla V.", ["/docente", "/docente/revision", "/docente/asistencia"], {
    skipLink: true,
    at: "Viernes 12:00",
  }),
);

await step("a teacher with sections in two stages passes (Andrés, not a tutor)", () =>
  checkAreas(
    "Prof. Andrés T.",
    ["/docente", "/docente/asistencia", "/docente/captura", "/docente/aprendizajes"],
    { skipLink: true },
  ),
);

await step("coordination passes in both areas", () =>
  checkAreas("Prof. Rosa C.", ["/direccion", "/docente", "/docente/revision"], {
    skipLink: true,
  }),
);

await step("empty staff states have their h1 and readable text on night", () =>
  checkAreas("Ps. Mariela G.", ["/docente/captura", "/docente/revision", "/docente/panel"], {
    skipLink: true,
  }),
);

await step("the syllabus and the two homes pass", async () => {
  await checkAreas(
    "Prof. Lucía M.",
    [
      "/silabos",
      "/silabos/global_primary-4-mat",
      "/silabos/global_primary-4-mat/editar?b=3",
      "/silabos/global_primary-4-mat/pegar?b=4",
    ],
    { at: "Jueves 10:00" },
  );
  await checkAreas("Prof. Rosa C.", ["/coordinacion", "/silabos/global_primary-4-cie?b=2"], {
    at: "Jueves 10:00",
  });
  await checkAreas(
    "Ps. Mariela G.",
    [
      "/bienestar",
      async (page) => {
        await page.goto(`${BASE}/bienestar`);
        return page.locator("[data-cases] a").first().getAttribute("href");
      },
    ],
    { at: "Jueves 10:00" },
  );
});

/** A visiting family's page, opened with its press (the device then remembers it). */
const invitation = (child) => async (page) => {
  await page.goto(`${BASE}/dev`);
  const href = await page.locator("#visitas a", { hasText: child }).getAttribute("href");
  await page.goto(`${BASE}${href}`);
  await page.getByRole("button", { name: "Abrir la invitación" }).click();
  await page.locator("[data-phase]").waitFor();
  return href;
};
const family = (child) => linkOn("/admision", `[data-family="${child}"]`);

await step("admission passes: the invitation in every state, and the team's pages", async () => {
  const at = "Jueves 10:00";
  const closed = async (page) => {
    await page.goto(`${BASE}/dev`);
    return page.locator("#visitas a").first().getAttribute("href");
  };
  await checkAreas(
    "Karen L.",
    [
      closed,
      ...["Olivia", "Julián", "Noa", "Maia"].map(invitation),
      "/invitacion/borrada",
      "/admision",
      "/admision/nueva",
      ...["Olivia", "Noa", "Simón", "Maia"].map(family),
    ],
    { at },
  );
  await checkAreas("Prof. Teresa N.", ["/direccion", family("Simón")], { at });
});

const inClass =
  (name, more = "") =>
  async (page) => {
    await page.goto(`${BASE}/perfil`);
    const href = await page.locator("[data-class] a", { hasText: name }).getAttribute("href");
    return `${href}${more}`;
  };
const childFile = (more) => async (page) => {
  await page.goto(`${BASE}/`);
  return `${await page.locator('[data-line="ficha"] a').getAttribute("href")}${more}`;
};
await step("the student's profile and the family's file pass", async () => {
  const at = "Jueves 10:00";
  await checkAreas("Prof. Lucía M.", ["/perfil", inClass("Valentina")], { at });
  await checkAreas(
    "Rosa Torres",
    ["", "/emergencia", "/hogar", "/identidad"].map((p) => childFile(p)),
    { at },
  );
});

await step("leadership and office pages pass", async () => {
  await checkAreas("Prof. Teresa N.", ["/direccion"], { skipLink: true });
  await checkAreas(
    "Karen L.",
    ["/admin", "/admin/nomina", "/admin/envios", "/admin/datos", "/perfil", "/admin/restricciones"],
    { skipLink: true },
  );
});

await step("Honest by Paradise passes for its manager and at the hand-over", async () => {
  await checkAreas(
    "Paola P.",
    ["/honest", "/honest/etiquetas", "/honest/pagos", "/honest/menus", "/honest/productos"],
    { skipLink: true },
  );
  await checkAreas("Elena S.", ["/honest/entrega"], { skipLink: true });
});

await step("student pages pass, with a skip link first", () =>
  checkAreas(
    "student:mateo",
    [
      "/estudiante",
      "/estudiante/ventanas",
      "/estudiante/mapa",
      "/estudiante/aprendizajes",
      "/estudiante/ascend",
    ],
    { skipLink: true },
  ),
);

await step("sign-in pages pass", async () => {
  const ctx = await browser.newContext({ viewport: PHONE, ...MOTION });
  const page = await ctx.newPage();
  const problems = [];
  for (const path of ["/entrar", "/entrar/familias", "/entrar/colegio", "/clase"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    for (const p of await audit(page)) problems.push(`${path}: ${p}`);
    problems.push(...(await reflows({}, path)));
  }
  await ctx.close();
  assert.deepEqual(problems, []);
});

await step("the window opens without motion when the family asks for reduced motion", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE, ...MOTION });
  await page.goto(`${BASE}${await firstLink("/ventana/")(page)}`);
  const durations = await page.evaluate(() =>
    [...document.querySelectorAll(".shutter-l, .shutter-r, .rise")].map(
      (e) => parseFloat(getComputedStyle(e).animationDuration) * 1000,
    ),
  );
  for (const ms of durations) assert.ok(ms < 1, `animation of ${ms} ms`);
  await ctx.close();
});

await step("entering a child's world has no motion with reduced motion", async () => {
  const { ctx, page } = await persona(browser, "Rosa Torres", { viewport: PHONE, ...MOTION });
  for (const n of [0, 1, 2]) {
    await page.goto(`${BASE}${await door(n)(page)}`, { waitUntil: "networkidle" });
    const moving = await page.evaluate(() =>
      [...document.querySelectorAll("[data-world-root] *")]
        .map((e) => {
          const s = getComputedStyle(e);
          return s.animationName !== "none" ? parseFloat(s.animationDuration) * 1000 : 0;
        })
        .filter((ms) => ms >= 1),
    );
    assert.deepEqual(moving, [], `door ${n}: animations with reduced motion`);
  }
  await ctx.close();
});

await browser.close();
finish();
