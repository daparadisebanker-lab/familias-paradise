// The stage worlds leave no residue (DESIGN_GUIDE §13; scoped-experience law 2).
//
// 1. Mount and unmount each world beside a host (/dev/galeria/etapas/prueba): the document,
//    the body and the host's own elements compute exactly the same before, during and after.
//    A neutral island inside the world computes the host's ink and ground.
// 2. Walk the gallery's doors: host → a door → the child's world → «Volver a las puertas»;
//    the host screenshot after the walk equals the one before, pixel for pixel. Each world
//    is a structurally different place (ground, name size) and keeps the way back visible.
// 3. Rosa Torres' Inicio: a screenshot, then a stage world (its stylesheet is now in the
//    document), then back to Inicio by client navigation: the screenshot is the same.
// 4. The teacher portal: the staff shell's bar and navigation are host chrome. Before, during
//    and after a section's frame (a StageScope variant="personal"), they compute the same,
//    and after the visit they are the same pixel for pixel, on a phone and on a desktop.
//
// Run by `pnpm test:e2e` (tests/e2e/run.mjs). Fictional seed only.
import {
  assert,
  BASE,
  chromium,
  DESKTOP,
  finish,
  persona,
  PHONE,
  resetDemo,
  SHOTS,
  step,
  watchErrors,
} from "./lib.mjs";

const STAGES = [
  { stage: "early_years", slug: "early-years", button: "Montar Early Years", child: "Thiago" },
  {
    stage: "global_primary",
    slug: "global-primary",
    button: "Montar Global Primary",
    child: "Valentina",
  },
  {
    stage: "global_secondary",
    slug: "global-secondary",
    button: "Montar Global Secondary",
    child: "Mateo",
  },
];

/** The host as the browser computes it, read by this script (not by the page). */
async function hostSnapshot(page) {
  return page.evaluate(() => {
    const props = [
      "color",
      "background-color",
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "letter-spacing",
      "outline-color",
      "border-top-color",
      "border-radius",
      "opacity",
      "transform",
      "filter",
      "z-index",
      "overflow",
      "position",
    ];
    const tokens = [];
    // Every custom property the document defines at :root, whatever its name.
    for (const sheet of document.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      const walk = (list) => {
        for (const r of list) {
          if (r.cssRules) walk(r.cssRules);
          if (r.selectorText === ":root" && r.style)
            for (const p of r.style) if (p.startsWith("--")) tokens.push(p);
        }
      };
      walk(rules);
    }
    const de = document.documentElement;
    const read = (el) => {
      const cs = getComputedStyle(el);
      return props.map((p) => `${p}:${cs.getPropertyValue(p)}`);
    };
    const probes = {};
    document.querySelectorAll("[data-host-probe]").forEach((el) => {
      const box = el.getBoundingClientRect();
      probes[el.dataset.hostProbe] = [...read(el), `box:${box.x},${box.y},${box.width}`];
    });
    // Next's router leaves an empty `style=""` on <html> after a client navigation (it sets
    // and clears scroll-behavior around the scroll). An empty attribute styles nothing, and
    // the computed styles below would show any real change: it is not the world's residue.
    const attrs = (el) =>
      [...el.attributes]
        .filter((a) => !(a.name === "style" && a.value.trim() === ""))
        .map((a) => `${a.name}=${a.value}`)
        .sort();
    return {
      html: attrs(de),
      body: attrs(document.body),
      htmlInline: de.getAttribute("style") ?? "",
      bodyInline: document.body.getAttribute("style") ?? "",
      rootTokens: [...new Set(tokens)]
        .sort()
        .map((t) => `${t}=${getComputedStyle(de).getPropertyValue(t).trim()}`),
      htmlStyle: read(de),
      bodyStyle: read(document.body),
      scroll: [window.scrollX, window.scrollY],
      probes,
    };
  });
}

/** The paths where two snapshots differ, with both values: a readable failure message. */
function differences(a, b, path = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (Array.isArray(a) && Array.isArray(b)) {
    const out = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++)
      out.push(...differences(a[i], b[i], `${path}[${i}]`));
    return out;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const out = [];
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      out.push(...differences(a[k], b[k], path ? `${path}.${k}` : k));
    return out;
  }
  return [`${path}: ${JSON.stringify(b)} → ${JSON.stringify(a)}`];
}

/** Fail with the exact properties that moved, not a truncated object diff. */
function sameHost(actual, expected, what) {
  const diff = differences(actual, expected);
  assert.ok(diff.length === 0, `${what}:\n${diff.slice(0, 12).join("\n")}`);
}

async function settled(page) {
  // The pointer rests where the last click was (a door, «Volver», a persona button): move
  // it off the page so no hover state is mistaken for residue.
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) =>
        img.complete ? null : new Promise((r) => img.addEventListener("load", r, { once: true })),
      ),
    );
  });
}

const browser = await chromium.launch();
await resetDemo(browser);

for (const viewport of [PHONE, DESKTOP]) {
  for (const { stage, button } of STAGES) {
    await step(
      `${stage} mounts and unmounts with no residue on the host (${viewport.width})`,
      async () => {
        const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
        const page = await ctx.newPage();
        const errors = [];
        watchErrors(page, errors);
        await page.goto(`${BASE}/dev/galeria/etapas/prueba`);
        await settled(page);
        const before = await hostSnapshot(page);
        assert.ok(Object.keys(before.probes).length >= 5, "the host has probes");
        assert.ok(before.rootTokens.length > 20, "root tokens are read");

        await page.getByRole("button", { name: button }).click();
        const world = page.locator("[data-proof-world]");
        await world.waitFor();
        const during = await hostSnapshot(page);
        sameHost(during, before, "the host changed while the world was open");

        // The world is itself: its own ground, set on its own element only.
        const ground = await world.evaluate((el) => getComputedStyle(el).backgroundColor);
        const host = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        if (stage !== "global_primary")
          assert.notEqual(ground, host, "the world has its own ground");
        assert.equal(await world.getAttribute("data-stage-world"), stage.replaceAll("_", "-"));

        // A neutral island inside the world computes the host's ink and ground.
        const island = await page
          .locator("[data-proof-island]")
          .evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
        const hostInk = await page.evaluate(() => [
          getComputedStyle(document.body).color,
          getComputedStyle(document.body).backgroundColor,
        ]);
        assert.deepEqual(island, hostInk, "the neutral island is host-styled");

        await page.getByRole("button", { name: "Desmontar el mundo" }).click();
        await world.waitFor({ state: "detached" });
        const after = await hostSnapshot(page);
        sameHost(after, before, "the host changed after the world closed");
        await page.locator('[data-proof-result="same"]').waitFor();
        assert.equal(
          await page.locator("[data-stage-world]").count(),
          0,
          "nothing of the world remains",
        );
        assert.deepEqual(errors, []);
        await ctx.close();
      },
    );
  }
}

for (const viewport of [PHONE, DESKTOP]) {
  await step(
    `gallery host → each door → world → back: host identical (${viewport.width})`,
    async () => {
      const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      const errors = [];
      watchErrors(page, errors);
      await page.goto(`${BASE}/dev/galeria/etapas`);
      await settled(page);
      const shotBefore = await page.screenshot({ animations: "disabled" });
      const snapBefore = await hostSnapshot(page);
      const doors = page.locator('[data-family="0"] a.fp-door-link');
      assert.equal(await doors.count(), 3, "Rosa's family has three doors");

      const grounds = [];
      for (const [i, { slug, child }] of STAGES.entries()) {
        const door = doors.nth(i);
        assert.match(await door.innerText(), new RegExp(child));
        await door.click();
        await page.waitForURL((u) => u.pathname === `/dev/galeria/etapas/${slug}`);
        const world = page.locator("[data-stage-world][data-world-root]");
        await world.waitFor();
        assert.equal(await page.locator("h1").innerText(), child);
        grounds.push(await world.evaluate((el) => getComputedStyle(el).backgroundColor));
        // The host bar above the world keeps the host's ink and ground.
        const bar = await page
          .locator("[data-host-bar] > *")
          .first()
          .evaluate((el) => getComputedStyle(el).color);
        assert.equal(bar, "rgb(40, 40, 43)", "the host bar keeps its night ink");
        const back = page.getByRole("link", { name: /Volver a las puertas/ });
        assert.ok(await back.isVisible(), "the way back is visible on arrival");
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/etapas-${slug}-${viewport.width}.png` });
        await back.click();
        await page.waitForURL((u) => u.pathname === "/dev/galeria/etapas");
        await page.locator("[data-gallery-host]").waitFor();
        await settled(page);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      assert.equal(new Set(grounds).size, 3, "three worlds, three grounds");

      const shotAfter = await page.screenshot({ animations: "disabled" });
      sameHost(await hostSnapshot(page), snapBefore, "the host's computed styles changed");
      assert.ok(shotAfter.equals(shotBefore), "the host screenshot changed after the walk");
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  );
}

await step(
  "Rosa's Inicio is identical after a stage world was opened in the same document",
  async () => {
    const { ctx, page } = await persona(browser, "Rosa Torres", {
      viewport: PHONE,
      reducedMotion: "reduce",
    });
    const errors = [];
    watchErrors(page, errors);
    assert.equal(new URL(page.url()).pathname, "/");
    await settled(page);
    const before = await page.screenshot({ animations: "disabled", fullPage: true });
    const snapBefore = await hostSnapshot(page);

    await page.goto(`${BASE}/dev/galeria/etapas/global-secondary?hijo=mateo`);
    await page.locator("[data-stage-world]").first().waitFor();
    const sheets = await page.evaluate(() =>
      [...document.styleSheets].some((s) => {
        try {
          return [...s.cssRules].some((r) => r.cssText.includes("data-stage-world"));
        } catch {
          return false;
        }
      }),
    );
    assert.ok(sheets, "the stage stylesheet is in the document");

    // Client navigation keeps the stylesheet loaded: the proof that it cannot reach the host.
    await page.evaluate(() => window.next.router.push("/"));
    await page.waitForURL((u) => u.pathname === "/");
    await page.locator("main").first().waitFor();
    await settled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await page.locator("[data-stage-world]").count(), 0);
    const after = await page.screenshot({ animations: "disabled", fullPage: true });
    sameHost(await hostSnapshot(page), snapBefore, "Inicio's computed styles changed");
    assert.ok(after.equals(before), "Inicio's screenshot changed after visiting a stage world");
    assert.deepEqual(errors, []);
    await ctx.close();
  },
);

/** The staff shell's host chrome: the shell, its bar and its navigation, as computed. */
async function chromeSnapshot(page) {
  return page.evaluate(() => {
    const props = ["color", "background-color", "font-family", "font-size", "border-top-color"];
    // The chrome's own boxes too; the page's length is the page's, not the chrome's.
    const read = (el, box = false) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const styles = props.map((p) => `${p}:${cs.getPropertyValue(p)}`);
      return box ? [...styles, `box:${r.width}x${r.height}`] : styles;
    };
    const shell = document.querySelector("[data-staff-shell]");
    return {
      shell: read(shell),
      bar: read(shell?.querySelector(":scope > div"), true),
      nav: read(document.querySelector("[data-staff-nav]"), true),
      list: read(document.querySelector("[data-staff-nav] ul"), true),
      html: read(document.documentElement),
      body: read(document.body),
    };
  });
}

for (const viewport of [PHONE, DESKTOP]) {
  await step(
    `the staff shell's bar and navigation are untouched by a section's frame (${viewport.width} px)`,
    async () => {
      const { ctx, page } = await persona(browser, "Prof. Lucía M.", {
        viewport,
        area: "Respuestas",
        reducedMotion: "reduce",
      });
      const errors = [];
      watchErrors(page, errors);
      const host = "/docente/estudiantes";
      const shoot = async () => {
        await page.evaluate(() => window.scrollTo(0, 0));
        const bar = await page
          .locator("[data-staff-shell] > div")
          .first()
          .screenshot({ animations: "disabled" });
        // On a phone the navigation is the fixed bottom bar; from 600 px, the row.
        const nav = await page
          .locator(viewport.width < 600 ? "[data-staff-bar]" : "[data-staff-nav]")
          .screenshot({ animations: "disabled" });
        return Buffer.concat([bar, nav]);
      };
      await page.goto(`${BASE}${host}`);
      await settled(page);
      assert.equal(await page.locator("[data-stage-world]").count(), 0, "a host page");
      const before = await shoot();
      const snapBefore = await chromeSnapshot(page);
      const docBefore = await hostSnapshot(page);

      // Into the section's world by client navigation: the frame is on the page, the stage
      // stylesheet is in the document, and the chrome still computes the same.
      await page.evaluate(() => window.next.router.push("/docente/panel"));
      await page.waitForURL((u) => u.pathname === "/docente/panel");
      await page.locator('[data-stage-world][data-world-variant="personal"]').first().waitFor();
      await settled(page);
      const during = await chromeSnapshot(page);
      sameHost(
        { ...during, list: null },
        { ...snapBefore, list: null },
        "the staff chrome changed inside a section's world",
      );

      await page.evaluate((h) => window.next.router.push(h), host);
      await page.waitForURL((u) => u.pathname === host);
      await page.locator("main").first().waitFor();
      await settled(page);
      assert.equal(await page.locator("[data-stage-world]").count(), 0);
      sameHost(await chromeSnapshot(page), snapBefore, "the staff chrome changed after the world");
      sameHost(await hostSnapshot(page), docBefore, "the document changed after the world");
      assert.ok(
        (await shoot()).equals(before),
        "the staff chrome's pixels changed after the world",
      );
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  );
}

await browser.close();
finish();
