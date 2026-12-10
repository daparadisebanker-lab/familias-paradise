// pnpm test:e2e — the end-to-end suite in a real browser against the real app.
//
// Starts the production build (`next start`; builds first if there is none) in demo mode on
// a free port, with a throw-away PGlite database and media folder under .data/, fixture
// adapters only (nothing leaves the machine), then runs each tests/e2e/*.e2e.mjs in order.
// Fictional seed only. Playwright is pre-installed in the environment, not a dependency.
//
//   E2E_PORT=3110   use this port instead of a free one
//   E2E_BUILD=1     rebuild even if .next/BUILD_ID exists (do this after changing code)
//   E2E_KEEP=1      keep the temporary database and media for inspection
//   E2E_ONLY=name   run only the scripts whose file name contains `name`
//   SHOTS=dir       save screenshots there
//   E2E_WEIGHTS=1   list every resource of the window-weight check
//   E2E_DATABASE_URL=postgresql://…   run against a Postgres that already has the schema
//                   and the fictional seed (pnpm db:hosted), as the hosted demo does:
//                   postgres.js driver, MEDIA_STORE=database. Never a database with real data.
//   E2E_RESET_COMMAND=…   with E2E_DATABASE_URL: shell command that rebuilds that database
//                   (schema and seed) between scripts, in place of the /dev reset
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const here = fileURLToPath(new URL(".", import.meta.url));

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

const port = Number(process.env.E2E_PORT) || (await freePort());
const base = `http://localhost:${port}`;
mkdirSync(join(root, ".data"), { recursive: true });
const work = mkdtempSync(join(root, ".data", "e2e-"));

const env = {
  ...process.env,
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  FAMILIAS_DEMO: "1",
  FAMILIAS_DEMO_ALLOW_REAL_DATABASE: process.env.E2E_DATABASE_URL ? "1" : "0",
  FAMILIAS_DEMO_NOW: "2027-05-27T10:00:00-05:00",
  APP_URL: base,
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
  PGLITE_DATA_DIR: join(work, "pglite"),
  MEDIA_DIR: join(work, "media"),
  AUTH_SECRET: randomBytes(32).toString("hex"),
  CRON_SECRET: randomBytes(24).toString("hex"),
  TRANSCRIBER: "fixture",
  DRAFTER: "fixture",
  MESSENGER: "fixture",
  MEDIA_STORE: process.env.E2E_DATABASE_URL ? "database" : "local",
  MONITOR: "console",
  LOG_LEVEL: process.env.LOG_LEVEL ?? "warn",
};

if (process.env.E2E_BUILD === "1" || !existsSync(join(root, ".next", "BUILD_ID"))) {
  console.log("e2e: building the app (next build)…");
  const built = spawnSync("pnpm", ["build"], { cwd: root, env, stdio: "inherit" });
  if (built.status !== 0) process.exit(built.status ?? 1);
}

console.log(`e2e: starting the app on ${base} (demo mode, temporary database)`);
const logFile = join(work, "server.log");
const logFd = openSync(logFile, "a");
const server = spawn(
  process.execPath,
  [join(root, "node_modules/next/dist/bin/next"), "start", "--port", String(port)],
  { cwd: root, env, stdio: ["ignore", logFd, logFd], detached: true },
);
// The scripts run with spawnSync, which blocks this process: a pipe would fill up and stall
// the server on its next log line, so the server writes to a file instead.
const serverLog = () => readFileSync(logFile, "utf8");

function stop() {
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {
    // already gone
  }
  if (process.env.E2E_KEEP !== "1") rmSync(work, { recursive: true, force: true });
  else console.log(`e2e: kept ${work}`);
}
process.on("SIGINT", () => {
  stop();
  process.exit(130);
});

async function waitReady() {
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    if (server.exitCode !== null) break;
    try {
      // /dev opens the database: the first request migrates and seeds it.
      const r = await fetch(`${base}/dev`, { redirect: "manual" });
      if (r.status === 200) return true;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

let code = 0;
if (!(await waitReady())) {
  console.error("e2e: the app did not start.\n" + serverLog().slice(-4000));
  code = 1;
} else {
  const only = process.env.E2E_ONLY;
  const scripts = readdirSync(here)
    .filter((f) => f.endsWith(".e2e.mjs") && (!only || f.includes(only)))
    .sort();
  for (const script of scripts) {
    console.log(`\n── ${script}`);
    const run = spawnSync(process.execPath, [join(here, script)], {
      cwd: root,
      env: { ...process.env, BASE: base },
      stdio: "inherit",
    });
    if (run.status !== 0) code = 1;
  }
  if (code !== 0) console.log("\ne2e: server log (last lines)\n" + serverLog().slice(-3000));
}
stop();
console.log(code === 0 ? "\ne2e: all scripts passed" : "\ne2e: FAILED");
process.exit(code);
