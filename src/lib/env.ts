import { z } from "zod";

/**
 * Server environment, validated once. Never import this from a client component: none of
 * these values belong in the browser. See .env.example for every variable.
 */
const flag = z
  .enum(["0", "1", "true", "false", ""])
  .optional()
  .transform((v) => v === "1" || v === "true");

/** Unset and empty ("KEY=" in an env file) both mean "not provided". */
const optional = <T extends z.ZodType>(t: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), t.optional());

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),

  APP_URL: z.url().default("http://localhost:3100"),

  // Database: Postgres URL (Supabase) or, when absent, PGlite in-process.
  DATABASE_URL: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined)),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(20).default(3),
  PGLITE_DATA_DIR: z.string().default(".data/pglite"),

  // One secret for sessions, code digests, link digests and media URLs (keys are derived
  // per purpose). 32+ characters. Required in production.
  AUTH_SECRET: optional(z.string().min(32)),
  CRON_SECRET: optional(z.string().min(16)),

  // Ports and adapters (src/lib/ports). Only fixture/local adapters exist today.
  TRANSCRIBER: z.enum(["fixture"]).default("fixture"),
  DRAFTER: z.enum(["fixture", "claude"]).default("fixture"),
  MESSENGER: z.enum(["fixture", "live"]).default("fixture"),
  // Claude drafter (DRAFTER=claude). Off by default; see docs/DRAFTING.md.
  ANTHROPIC_API_KEY: optional(z.string().min(20)),
  DRAFTER_MODEL: z.string().min(3).max(80).default("claude-opus-5-5"),
  DRAFTER_EFFORT: z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
  DRAFTER_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(60_000).default(30_000),
  // "database" keeps objects in public.media_objects (hosted demo without object storage).
  MEDIA_STORE: z.enum(["local", "database"]).default("local"),
  MEDIA_DIR: z.string().default(".data/media"),
  MONITOR: z.enum(["console", "none"]).default("console"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  // Delivery (E5, docs/DELIVERY.md). Used only with MESSENGER=live; each channel is off
  // until its variables are set. Never commit values.
  WHATSAPP_PHONE_NUMBER_ID: optional(z.string().regex(/^\d{5,30}$/)),
  WHATSAPP_ACCESS_TOKEN: optional(z.string().min(20)),
  WHATSAPP_API_VERSION: z
    .string()
    .regex(/^v\d+\.\d+$/)
    .default("v23.0"),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().min(2).max(10).default("es"),
  // Webhook: X-Hub-Signature-256 key and the subscription handshake token.
  WHATSAPP_APP_SECRET: optional(z.string().min(16)),
  WHATSAPP_VERIFY_TOKEN: optional(z.string().min(16)),
  EMAIL_PROVIDER: optional(z.enum(["resend"])),
  EMAIL_API_KEY: optional(z.string().min(10)),
  EMAIL_FROM: optional(z.string().min(5).max(200)),
  EMAIL_REPLY_TO: optional(z.email()),

  // Demo mode: /dev tools, persona switcher, time travel. Never with real data.
  FAMILIAS_DEMO: flag,
  FAMILIAS_DEMO_ALLOW_REAL_DATABASE: flag,
  // Demo "now" (ISO with offset). The clock starts here and runs forward from boot.
  FAMILIAS_DEMO_NOW: optional(z.iso.datetime({ offset: true })),

  // Monthly ceiling for recorded AI run costs, in US dollars (E14-07, D-12). Unset: no
  // ceiling is shown; the dashboard only sums what was recorded.
  FAMILIAS_MONTHLY_COST_CEILING_USD: optional(z.coerce.number().positive()),
});

export type Env = z.infer<typeof schema>;

const DEV_ONLY_SECRET = "dev-only-secret-not-for-production-0000000000";

function load(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

let cached: Env | undefined;

export function env(): Env {
  cached ??= load();
  return cached;
}

/** Test hook: re-read process.env on next access. */
export function resetEnvCache(): void {
  cached = undefined;
}

export function isProductionRuntime(e: Env = env()): boolean {
  return e.NODE_ENV === "production" || e.VERCEL_ENV === "production";
}

/**
 * The development fallback is public (it is in this file), so anything signed with it can
 * be forged: sessions, media URLs. It is allowed only for a production build run locally
 * on PGlite (`pnpm start`, the e2e suite); any hosted deployment (VERCEL_ENV set) or any
 * real database needs AUTH_SECRET, demo or not.
 */
export function authSecret(e: Env = env()): string {
  if (e.AUTH_SECRET) return e.AUTH_SECRET;
  if (isProductionRuntime(e) && (e.DATABASE_URL || e.VERCEL_ENV)) {
    throw new Error("AUTH_SECRET is required in production.");
  }
  return DEV_ONLY_SECRET;
}

/**
 * Demo mode is on only when FAMILIAS_DEMO is set AND it is safe: never in a production
 * runtime connected to a real database, unless FAMILIAS_DEMO_ALLOW_REAL_DATABASE is also
 * set (for a preview deployment that holds fictional data only).
 */
export function demoStatus(e: Env = env()): { enabled: boolean; reason: string } {
  if (!e.FAMILIAS_DEMO) return { enabled: false, reason: "FAMILIAS_DEMO is not set" };
  if (isProductionRuntime(e) && e.DATABASE_URL && !e.FAMILIAS_DEMO_ALLOW_REAL_DATABASE) {
    return {
      enabled: false,
      reason:
        "Refused: production runtime with DATABASE_URL requires FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1",
    };
  }
  return { enabled: true, reason: "FAMILIAS_DEMO=1" };
}

export function isDemo(e: Env = env()): boolean {
  return demoStatus(e).enabled;
}
