/**
 * Browser side of the change feed: poll GET /api/cambios twice a second, drop
 * repeats (the feed re-reads a short window on purpose), hand new changes to the caller.
 * No dependency on React; `LiveProvider` and `LiveRefresh` (src/components/live) wrap it.
 *
 *   const stop = pollChanges({ onChanges: (cs) => router.refresh() });
 *
 * Robustness (v2 §6):
 *  - one request at a time per poller, one short transaction per request on the server;
 *  - paused while the tab is hidden, resumed with an immediate poll when it shows again;
 *  - after a failed request (network, 5xx, 401) it backs off: 1 s, 2 s, 4 s … up to 15 s,
 *    and returns to the normal interval after the first success;
 *  - when the browser comes back online it polls at once (a dropped connection recovers
 *    without waiting for the backoff);
 *  - a cursor from the server render (`cursor`) means nothing written after the page was
 *    rendered is missed, even if the first poll waits (`firstDelayMs`).
 */
import type { Change, ChangeKind, ChangesPage } from "./types";

export interface PollOptions {
  /** Called with the new changes of one poll (already filtered and deduplicated). */
  onChanges: (changes: Change[]) => void;
  /** Only these kinds (default: all). */
  kinds?: readonly ChangeKind[];
  /** Only changes about this student (default: all the actor may read). */
  studentId?: string;
  /** Milliseconds between polls; default 500, so a write shows well within a second. */
  intervalMs?: number;
  /** Default "/api/cambios" (may carry a query string, e.g. "?vista=familia"). */
  url?: string;
  /** Start from this cursor (from the server render) instead of asking for a fresh one. */
  cursor?: string | null;
  /** Wait this long before the first poll (default 0). */
  firstDelayMs?: number;
  /** Called once, after the first poll set the cursor: changes from here on are reported. */
  onReady?: () => void;
  /** Called after each failed request with the delay before the next try. */
  onError?: (retryInMs: number) => void;
  /** For tests. */
  fetchImpl?: typeof fetch;
}

export const POLL_INTERVAL_MS = 500;
export const MAX_BACKOFF_MS = 15_000;

/** Delay after `failures` consecutive failures (1 → 1 s, 2 → 2 s, … capped at 15 s). */
export function backoffMs(failures: number, interval = POLL_INTERVAL_MS): number {
  if (failures <= 0) return interval;
  return Math.min(MAX_BACKOFF_MS, 1000 * 2 ** (failures - 1));
}

/** Keep the last ids seen; the overlap re-reads only seconds of history. */
const SEEN_LIMIT = 2000;

export function pollChanges(options: PollOptions): () => void {
  const interval = options.intervalMs ?? POLL_INTERVAL_MS;
  const doFetch = options.fetchImpl ?? fetch;
  const url = options.url ?? "/api/cambios";
  const join = url.includes("?") ? "&" : "?";
  const seen = new Set<string>();
  let cursor: string | null = options.cursor ?? null;
  let ready = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let inFlight = false;

  const remember = (id: string) => {
    seen.add(id);
    if (seen.size > SEEN_LIMIT) seen.delete(seen.values().next().value!);
  };

  const tick = async () => {
    if (stopped || inFlight) return;
    inFlight = true;
    let next = interval;
    try {
      const q = cursor ? `${url}${join}desde=${encodeURIComponent(cursor)}` : url;
      const res = await doFetch(q, { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const page = (await res.json()) as ChangesPage;
      failures = 0;
      cursor = page.cursor;
      if (!ready) {
        ready = true;
        options.onReady?.();
      }
      const fresh = page.changes.filter((c) => {
        if (seen.has(c.id)) return false;
        remember(c.id);
        if (options.kinds && !options.kinds.includes(c.kind)) return false;
        if (options.studentId && c.studentId !== options.studentId) return false;
        return true;
      });
      if (fresh.length > 0 && !stopped) options.onChanges(fresh);
      if (page.more) next = 0;
    } catch {
      failures += 1;
      next = backoffMs(failures, interval);
      options.onError?.(next);
    } finally {
      inFlight = false;
    }
    schedule(next);
  };

  const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

  const schedule = (ms: number) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = null;
    if (hidden()) return;
    timer = setTimeout(() => void tick(), ms);
  };

  const onVisibility = () => {
    if (!hidden()) schedule(0);
    else if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  const onOnline = () => {
    failures = 0;
    schedule(0);
  };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
  if (typeof window !== "undefined") window.addEventListener("online", onOnline);

  schedule(options.firstDelayMs ?? 0);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibility);
    }
    if (typeof window !== "undefined") window.removeEventListener("online", onOnline);
  };
}
