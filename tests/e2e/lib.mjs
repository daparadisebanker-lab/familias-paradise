// Shared helpers for the end-to-end scripts (tests/e2e/*.e2e.mjs). Playwright is
// pre-installed in the environment and deliberately not a dependency of the app.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
export const { chromium } = require("playwright");

export const BASE = process.env.BASE ?? "http://localhost:3110";
export const SHOTS = process.env.SHOTS ?? null;
export const DESKTOP = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };

const results = [];

/** One named check. A failure is recorded and the script carries on to the next step. */
export async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`ok   ${name} (${Date.now() - started} ms)`);
    return true;
  } catch (error) {
    results.push({ name, ok: false });
    const lines = String(error?.stack ?? error)
      .split("\n")
      .slice(0, 6);
    console.log(`FAIL ${name}\n     ${lines.join("\n     ")}`);
    return false;
  }
}

/** Print the tally and exit non-zero if any step failed. */
export function finish() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
}

/** Collect uncaught page errors and console errors (network noise excluded). */
export function watchErrors(page, bucket) {
  page.on("pageerror", (e) => bucket.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(m.text())
    )
      bucket.push(`console: ${m.text().slice(0, 300)}`);
  });
}

/**
 * Move this browser's demo clock to one of the /dev moments (its button label starts with
 * `moment`, e.g. "Viernes 4:00 p. m."). The clock is a per-browser cookie; jobs run from
 * /dev use it too.
 */
export async function travel(page, moment) {
  await page.goto(`${BASE}/dev`);
  // The action redirects to /dev#reloj: wait for that, not for /dev (already there).
  await Promise.all([
    page.waitForURL((u) => u.pathname === "/dev" && u.hash === "#reloj"),
    page
      .locator("#reloj")
      .getByRole("button", { name: new RegExp(`^${moment}`) })
      .click(),
  ]);
}

/**
 * A new browser context signed in through the /dev persona switcher, at a demo moment, on
 * the area button `area` (e.g. "Revisión"; default: the first one, the person's home).
 */
export async function persona(browser, who, { at, area, viewport = PHONE, ...options } = {}) {
  const ctx = await browser.newContext({ viewport, ...options });
  const page = await ctx.newPage();
  if (at) await travel(page, at);
  else await page.goto(`${BASE}/dev`);
  // "student:mateo" picks the student persona (family rows list children's names too).
  const form = who.startsWith("student:")
    ? page
        .locator('form:has(input[name="kind"][value="student"])', { hasText: who.slice(8) })
        .first()
    : page.locator("form", { hasText: who }).first();
  const button = area
    ? form.getByRole("button", { name: area, exact: true })
    : form.getByRole("button").first();
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/dev")), button.click()]);
  return { ctx, page };
}

/** Run a scheduled job from /dev at this browser's demo time; returns its status. */
export async function runJob(page, name) {
  await page.goto(`${BASE}/dev`);
  const form = page.locator("#trabajos form", { hasText: name });
  await Promise.all([
    page.waitForURL((u) => u.searchParams.get("trabajo") === name),
    form.getByRole("button", { name: "Ejecutar ahora" }).click(),
  ]);
  return new URL(page.url()).searchParams.get("resultado");
}

/** Poll `fn` until it returns a truthy value (or throw after `timeout` ms). */
export async function eventually(fn, { timeout = 30_000, every = 500, what = "condition" } = {}) {
  const until = Date.now() + timeout;
  let last;
  while (Date.now() < until) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (error) {
      last = error;
    }
    await new Promise((r) => setTimeout(r, every));
  }
  throw new Error(`timed out waiting for ${what}${last ? `: ${last.message}` : ""}`);
}

/** GET as this page's session, without following redirects. */
export async function fetchAs(page, path, init = {}) {
  const r = await page.request.get(`${BASE}${path}`, { maxRedirects: 0, ...init });
  return { status: r.status(), body: await r.text(), headers: r.headers() };
}

export { assert };

/** Throw the demo database away and re-seed it, so each script starts from the same week. */
export async function resetDemo(browser) {
  // Against a Postgres (E2E_DATABASE_URL) the /dev reset does not apply: the runner's
  // E2E_RESET_COMMAND rebuilds the schema and the seed from outside the app.
  if (process.env.E2E_RESET_COMMAND) {
    const done = spawnSync(process.env.E2E_RESET_COMMAND, { shell: true, stdio: "inherit" });
    if (done.status !== 0) throw new Error("E2E_RESET_COMMAND failed");
    return;
  }
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dev`);
  await page.getByRole("button", { name: "Borrar y volver a cargar los datos de la demo" }).click();
  await page.waitForURL(/reset=1/);
  // The next request re-creates, migrates and seeds the database.
  await page.goto(`${BASE}/dev`);
  await ctx.close();
}
