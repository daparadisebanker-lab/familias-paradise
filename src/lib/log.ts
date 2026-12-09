/**
 * Structured logger (E0-07). One JSON line per event on stdout/stderr, readable by Vercel
 * and any log drain. It must never carry personal data: only event names, ids, counts,
 * durations and codes. Fields whose names suggest content or contact data are dropped, and
 * string values that look like an e-mail address or phone number are masked, so a careless
 * call cannot leak them. Errors are forwarded to the Monitor port (src/lib/ports/monitor.ts).
 */
type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

// Keys that would carry personal or child content. Matched case-insensitively.
const BLOCKED_KEY =
  /(name|phone|email|mail|address|text|moment|transcript|words|question|body|token|code|secret|password|cookie|authorization|content|message|note|reason_text)/i;
// Explicitly allowed even though they match the pattern above.
const ALLOWED_KEYS = new Set(["errorCode", "statusCode", "code_length", "template", "event"]);

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const PHONE = /\+?\d[\d\s-]{7,}\d/g;

export function scrub(fields: Fields): Fields {
  const out: Fields = {};
  for (const [key, value] of Object.entries(fields)) {
    if (BLOCKED_KEY.test(key) && !ALLOWED_KEYS.has(key)) {
      out[key] = "[redacted]";
      continue;
    }
    if (typeof value === "string") {
      out[key] = value.replace(EMAIL, "[email]").replace(PHONE, "[phone]").slice(0, 200);
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      out[key] = value;
    } else if (value instanceof Date) {
      out[key] = value.toISOString();
    } else if (Array.isArray(value)) {
      out[key] = `[array:${value.length}]`;
    } else if (value !== undefined) {
      out[key] = "[object]";
    }
  }
  return out;
}

/** Postgres error code and our own `prefix: …` codes, without the free-text message. */
export function errorCode(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as { code?: unknown; message?: unknown };
    const message = typeof e.message === "string" ? e.message : "";
    const own = /^([a-z_]+):/.exec(message)?.[1];
    if (own) return own;
    if (typeof e.code === "string") return e.code;
  }
  return "unknown";
}

let threshold: number = LEVELS[(process.env.LOG_LEVEL as Level) ?? "info"] ?? LEVELS.info;
let sink: (line: string, level: Level) => void = (line, level) => {
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
};

function emit(level: Level, event: string, fields: Fields = {}): void {
  if (LEVELS[level] < threshold) return;
  sink(JSON.stringify({ t: new Date().toISOString(), level, event, ...scrub(fields) }), level);
}

export const log = {
  debug: (event: string, fields?: Fields) => emit("debug", event, fields),
  info: (event: string, fields?: Fields) => emit("info", event, fields),
  warn: (event: string, fields?: Fields) => emit("warn", event, fields),
  error: (event: string, error: unknown, fields?: Fields) => {
    emit("error", event, { ...fields, errorCode: errorCode(error) });
    void import("@/lib/ports/monitor").then(({ getMonitor }) =>
      getMonitor().captureError(event, error, scrub(fields ?? {})),
    );
  },
};

/** Test hook: capture log lines and set the level. */
export function configureLog(options: {
  level?: Level;
  sink?: (line: string, level: Level) => void;
}): void {
  if (options.level) threshold = LEVELS[options.level];
  if (options.sink) sink = options.sink;
}
