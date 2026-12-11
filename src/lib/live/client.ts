/**
 * Browser side of the change feed: poll GET /api/cambios twice a second, drop
 * repeats (the feed re-reads a short window on purpose), hand new changes to the caller.
 * No dependency on React; `LiveRefresh` (src/components/live) wraps it for a page.
 *
 *   const stop = pollChanges({ onChanges: (cs) => router.refresh() });
 *
 * Polling pauses while the tab is hidden and resumes (with an immediate poll) when it
 * shows again. A failed request waits one interval and tries again.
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
  /** Default "/api/cambios". */
  url?: string;
  /** Called once, after the first poll set the cursor: changes from here on are reported. */
  onReady?: () => void;
  /** For tests. */
  fetchImpl?: typeof fetch;
}

export const POLL_INTERVAL_MS = 500;

/** Keep the last ids seen; the overlap re-reads only seconds of history. */
const SEEN_LIMIT = 2000;

export function pollChanges(options: PollOptions): () => void {
  const interval = options.intervalMs ?? POLL_INTERVAL_MS;
  const doFetch = options.fetchImpl ?? fetch;
  const url = options.url ?? "/api/cambios";
  const seen = new Set<string>();
  let cursor: string | null = null;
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
    let again = false;
    try {
      const q = cursor ? `?desde=${encodeURIComponent(cursor)}` : "";
      const res = await doFetch(`${url}${q}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (res.ok) {
        const page = (await res.json()) as ChangesPage;
        const first = cursor === null;
        cursor = page.cursor;
        if (first) options.onReady?.();
        const fresh = page.changes.filter((c) => {
          if (seen.has(c.id)) return false;
          remember(c.id);
          if (options.kinds && !options.kinds.includes(c.kind)) return false;
          if (options.studentId && c.studentId !== options.studentId) return false;
          return true;
        });
        if (fresh.length > 0) options.onChanges(fresh);
        again = page.more;
      }
    } catch {
      // Network blip: try again next interval.
    } finally {
      inFlight = false;
    }
    schedule(again ? 0 : interval);
  };

  const schedule = (ms: number) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    timer = setTimeout(() => void tick(), ms);
  };

  const onVisibility = () => {
    if (document.visibilityState === "visible") schedule(0);
    else if (timer) clearTimeout(timer);
  };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);

  schedule(0);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}
