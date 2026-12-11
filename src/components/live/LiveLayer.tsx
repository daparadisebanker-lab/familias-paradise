"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { Record } from "@/components/ui/Eyebrow";
import { formatTime } from "@/lib/format";
import { pollChanges } from "@/lib/live/client";
import type { Change } from "@/lib/live/types";

import type { LiveListener } from "./LiveProvider";

/**
 * The working part of an area's live layer, loaded by `LiveProvider` after the page has
 * settled (see the contract there): the poller, the refresh, the mark on what changed and
 * the area's «Recién actualizado» line. Rendered inside the area's status region.
 */
export const FLASH_MS = 2400;

/** Mark the elements that show what changed (`data-live-kinds`, `data-live-student`). */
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

export interface LiveLayerProps {
  cursor: string | null;
  offsetMs: number;
  view: "docente" | "familia" | null;
  /** False while a page shows its own line (`LiveRefresh`). */
  showStatus: boolean;
  /** `LiveRefresh` lines listening under this area. */
  listeners: ReadonlySet<LiveListener>;
  onReady: () => void;
}

export function LiveLayer({
  cursor,
  offsetMs,
  view,
  showStatus,
  listeners,
  onReady,
}: LiveLayerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // The real time a change landed; shown with the clock offset of the latest render, so
  // after «Adelantar al viernes» the line shows the new demo time, not the old one.
  const [landed, setLanded] = useState<number | null>(null);
  const toFlash = useRef<Change[]>([]);

  useEffect(() => {
    return pollChanges({
      cursor,
      url: view ? `/api/cambios?vista=${view}` : "/api/cambios",
      onReady,
      onChanges: (changes) => {
        const shown = changes.filter((c) => c.kind !== "demo");
        if (shown.length > 0) {
          const at = Date.now();
          toFlash.current.push(...shown);
          setLanded(at);
          for (const fn of listeners) fn(shown, at);
        }
        startTransition(() => router.refresh());
      },
    });
    // The cursor only seeds the first poll; a new render must not restart the poller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, router, listeners]);

  // When the refreshed page is in, mark what changed.
  useEffect(() => {
    if (pending || toFlash.current.length === 0) return;
    const batch = toFlash.current;
    toFlash.current = [];
    flashChanged(batch);
  }, [pending, landed]);

  return landed && showStatus ? (
    <Record className="py-2">Recién actualizado · {formatTime(new Date(landed + offsetMs))}</Record>
  ) : null;
}
