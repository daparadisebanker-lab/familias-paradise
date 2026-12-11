"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";

import type { Change } from "@/lib/live/types";

import type { LiveLayerProps } from "./LiveLayer";

/**
 * One live layer per area (v2 §6). Mounted by the family layout, the staff shell and the
 * student layout, so every page under them stays current without a reload:
 *
 *  - ONE poller per tab (`pollChanges`, 500 ms, paused when hidden, backoff on errors),
 *    started from the cursor of the server render, so nothing written after the page was
 *    rendered is missed;
 *  - when something lands, ONE `router.refresh()` (the normal loaders, the normal RLS);
 *  - then a brief, calm mark on what changed: every element that declares
 *    `data-live-kinds="asistencia evidencia"` (space- or comma-separated change kinds) and,
 *    optionally, `data-live-student="<student id>"`, matching a landed change, gets
 *    `data-live-flash` for 2.4 s (globals.css: one outline fade; none with reduced motion,
 *    where the outline simply shows and goes);
 *  - the status line «Recién actualizado · 10:42 a. m.» (Lima time, the page's clock),
 *    shown by the area unless a page shows its own (`LiveRefresh` registers itself).
 *
 * Weight: this file needs React only. The poller, the refresh, the mark and the status line
 * live in `LiveLayer`, loaded `LIVE_START_MS` after the page's load event, so the first
 * paint carries none of it (the Momento page keeps its 300 KB budget; tests/e2e/weekly-loop).
 * Nothing here may import `next/link` or a module that does (such as ui/Button.tsx): the
 * bundler counts a layout's client references by import graph, and that alone added 13 KB
 * to every family page.
 *
 * `demo` changes (the live demo reset or moved its clock) refresh the page silently.
 */
export type LiveListener = (changes: Change[], realMs: number) => void;

interface LiveContextValue {
  /** `realMs`: the real time the changes landed (add the page's clock offset to show it). */
  subscribe(fn: LiveListener): () => void;
  /** A page that shows its own status line hides the area's. */
  claimStatus(): () => void;
}

const LiveContext = createContext<LiveContextValue | null>(null);

export function useLive(): LiveContextValue | null {
  return useContext(LiveContext);
}

/** The live layer's code loads this long after the page's load event. */
export const LIVE_START_MS = 1200;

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
  const [listeners] = useState(() => new Set<LiveListener>());
  const [claims, setClaims] = useState(0);
  // Set once the first poll answered (tests and the demo wait for it).
  const [ready, setReady] = useState(false);
  const [Layer, setLayer] = useState<ComponentType<LiveLayerProps> | null>(null);

  useEffect(() => {
    let gone = false;
    let timer: number | undefined;
    // Counted from the page's load event, not from mount: on a slow first visit the page's
    // own fonts and scripts finish first, and the live code never competes with them.
    const start = () => {
      timer = window.setTimeout(() => {
        void import("./LiveLayer").then((m) => {
          if (!gone) setLayer(() => m.LiveLayer);
        });
      }, LIVE_START_MS);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      gone = true;
      window.removeEventListener("load", start);
      window.clearTimeout(timer);
    };
  }, []);

  const value = useMemo<LiveContextValue>(
    () => ({
      subscribe(fn) {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      claimStatus() {
        setClaims((n) => n + 1);
        return () => setClaims((n) => n - 1);
      },
    }),
    [listeners],
  );

  const layer = Layer ? (
    <Layer
      cursor={cursor}
      offsetMs={offsetMs}
      view={view ?? null}
      showStatus={status && claims === 0}
      listeners={listeners}
      onReady={() => setReady(true)}
    />
  ) : null;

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
          {layer}
        </div>
      ) : (
        layer
      )}
      {children}
    </LiveContext.Provider>
  );
}
