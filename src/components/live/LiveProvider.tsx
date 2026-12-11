"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { Record } from "@/components/ui/Eyebrow";
import { formatTime } from "@/lib/format";
import type { Change } from "@/lib/live/types";

/**
 * One live layer per area (v2 §6). Mounted by the family layout, the staff shell and the
 * student layout, so every page under them stays current without a reload:
 *
 *  - ONE poller per tab (`pollChanges`, 500 ms, paused when hidden, backoff on errors),
 *    started from the cursor of the server render, so nothing written after the page was
 *    rendered is missed. Its code loads after the page has settled (`LIVE_START_MS`): the
 *    first paint carries none of it (the Momento page keeps its weight budget);
 *  - when something lands, ONE `router.refresh()` (the normal loaders, the normal RLS);
 *  - then a brief, calm mark on what changed: every element that declares
 *    `data-live-kinds="asistencia evidencia"` (space- or comma-separated change kinds) and,
 *    optionally, `data-live-student="<student id>"`, matching a landed change, gets
 *    `data-live-flash` for 2.4 s (globals.css: one outline fade; none with reduced motion,
 *    where the outline simply shows and goes);
 *  - the status line «Recién actualizado · 10:42 a. m.» (Lima time, the page's clock),
 *    shown by the area unless a page shows its own (`LiveRefresh` registers itself).
 *
 * `demo` changes (the live demo reset or moved its clock) refresh the page silently.
 */
interface LiveContextValue {
  /** `realMs`: the real time the changes landed (add the page's clock offset to show it). */
  subscribe(fn: (changes: Change[], realMs: number) => void): () => void;
  /** A page that shows its own status line hides the area's. */
  claimStatus(): () => void;
}

const LiveContext = createContext<LiveContextValue | null>(null);

export function useLive(): LiveContextValue | null {
  return useContext(LiveContext);
}

export const FLASH_MS = 2400;
/** The poller's code loads this long after the page mounts. */
export const LIVE_START_MS = 1200;

/** Mark the elements that show what changed (see the contract above). */
export function flashChanged(changes: readonly Change[], root: ParentNode = document): number {
  let n = 0;
  for (const el of root.querySelectorAll<HTMLElement>("[data-live-kinds]")) {
    const kinds = (el.dataset.liveKinds ?? "").split(/[\s,]+/).filter(Boolean);
    const student = el.dataset.liveStudent;
    const hit = changes.some(
      (c) => kinds.includes(c.kind) && (!student || !c.studentId || c.studentId === student),
    );
    if (!hit) continue;
    el.removeAttribute("data-live-flash");
    void el.offsetWidth; // restart the fade if it was already running
    el.setAttribute("data-live-flash", "");
    window.setTimeout(() => el.removeAttribute("data-live-flash"), FLASH_MS);
    n += 1;
  }
  return n;
}

export function LiveProvider({
  cursor,
  offsetMs = 0,
  view,
  status = true,
  statusClassName = "mx-auto w-full max-w-[1440px] px-6 lg:px-12",
  children,
}: {
  /** The feed's cursor at render time (changesSince(actor, null)). */
  cursor: string | null;
  /** Request clock minus real clock (demo time), so printed times match the page's. */
  offsetMs?: number;
  /** In the live demo, which view polls (both views share one browser's cookies). */
  view?: "docente" | "familia" | null;
  /** Show the area's status line (pages may show their own instead). */
  status?: boolean;
  /** Where the status line sits (the area's column). */
  statusClassName?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // The real time a change landed; shown with the clock offset of the latest render, so
  // after «Adelantar al viernes» the line shows the new demo time, not the old one.
  const [landed, setLanded] = useState<number | null>(null);
  const [claims, setClaims] = useState(0);
  // Set once the first poll answered (tests and the demo wait for it).
  const [ready, setReady] = useState(false);
  const toFlash = useRef<Change[]>([]);
  const listeners = useRef(new Set<(changes: Change[], realMs: number) => void>());

  useEffect(() => {
    let stop: (() => void) | null = null;
    let gone = false;
    const timer = window.setTimeout(() => {
      void import("@/lib/live/client").then(({ pollChanges }) => {
        if (gone) return;
        stop = pollChanges({
          cursor,
          url: view ? `/api/cambios?vista=${view}` : "/api/cambios",
          onReady: () => setReady(true),
          onChanges: (changes) => {
            const shown = changes.filter((c) => c.kind !== "demo");
            if (shown.length > 0) {
              const at = Date.now();
              toFlash.current.push(...shown);
              setLanded(at);
              for (const fn of listeners.current) fn(shown, at);
            }
            startTransition(() => router.refresh());
          },
        });
      });
    }, LIVE_START_MS);
    return () => {
      gone = true;
      window.clearTimeout(timer);
      stop?.();
    };
    // The cursor only seeds the first poll; a new render must not restart the poller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, router]);

  // When the refreshed page is in, mark what changed.
  useEffect(() => {
    if (pending || toFlash.current.length === 0) return;
    const batch = toFlash.current;
    toFlash.current = [];
    flashChanged(batch);
  }, [pending, landed]);

  const subscribe = useCallback((fn: (changes: Change[], realMs: number) => void) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);
  const claimStatus = useCallback(() => {
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);
  const value = useMemo(() => ({ subscribe, claimStatus }), [subscribe, claimStatus]);

  return (
    <LiveContext.Provider value={value}>
      {status ? (
        <div
          role="status"
          aria-live="polite"
          data-live-status
          data-live-ready={ready ? "" : undefined}
          className={statusClassName}
        >
          {landed && claims === 0 ? (
            <Record className="py-2">
              Recién actualizado · {formatTime(new Date(landed + offsetMs))}
            </Record>
          ) : null}
        </div>
      ) : null}
      {children}
    </LiveContext.Provider>
  );
}
