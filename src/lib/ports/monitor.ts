import { env } from "@/lib/env";

/**
 * Monitor port: where errors go (E0-07). Today: the console (Vercel logs) or nowhere.
 * A hosted error tracker can be added as an adapter; it must receive the same scrubbed
 * context the logger sends, never request bodies or personal data.
 */
export interface Monitor {
  readonly name: string;
  captureError(event: string, error: unknown, context: Record<string, unknown>): void;
}

const consoleMonitor: Monitor = {
  name: "console",
  captureError(event, error) {
    // The structured log line is already written by log.error; add the stack in development.
    if (process.env.NODE_ENV === "development" && error instanceof Error) {
      console.error(`[monitor] ${event}`, error.stack);
    }
  },
};

const noneMonitor: Monitor = { name: "none", captureError() {} };

let override: Monitor | null = null;

export function getMonitor(): Monitor {
  if (override) return override;
  return env().MONITOR === "none" ? noneMonitor : consoleMonitor;
}

export function setMonitor(monitor: Monitor | null): void {
  override = monitor;
}
