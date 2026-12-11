"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Record } from "@/components/ui/Eyebrow";
import { formatTime } from "@/lib/format";
import { pollChanges } from "@/lib/live/client";
import type { ChangeKind } from "@/lib/live/types";

import { useLive } from "./LiveProvider";

/**
 * A page's own «Recién actualizado · 10:42 a. m.» line, where the page wants it.
 *
 * Under a `LiveProvider` (the family layout, the staff shell, the student layout) it only
 * listens: the area already polls once per tab and refreshes the page; this line shows the
 * time when a change of `kinds` (about `studentId`, if given) lands, and hides the area's
 * own status line while it is mounted. Without a provider it polls by itself and refreshes
 * the page, as before.
 *
 * `offsetMs` is the request clock minus the real clock (demo time), so the time shown is
 * the page's time. Renders nothing until a change lands.
 */
export function LiveRefresh({
  kinds,
  studentId,
  offsetMs = 0,
  className,
  tone = "muted",
}: {
  kinds?: readonly ChangeKind[];
  studentId?: string;
  offsetMs?: number;
  className?: string;
  /** `inherit` inside a stage world: the line takes the world's own muted ink. */
  tone?: "muted" | "inherit";
}) {
  const router = useRouter();
  const live = useLive();
  /** Real time of the last change shown; printed with the latest render's clock offset. */
  const [landed, setLanded] = useState<number | null>(null);
  const key = kinds?.join(",") ?? "";

  useEffect(() => {
    const only = key ? (key.split(",") as ChangeKind[]) : undefined;
    if (live) {
      const release = live.claimStatus();
      const unsubscribe = live.subscribe((changes, realMs) => {
        const hit = changes.some(
          (c) =>
            (!only || only.includes(c.kind)) &&
            (!studentId || !c.studentId || c.studentId === studentId),
        );
        if (hit) setLanded(realMs);
      });
      return () => {
        unsubscribe();
        release();
      };
    }
    return pollChanges({
      kinds: only,
      studentId,
      onChanges: () => {
        router.refresh();
        setLanded(Date.now());
      },
    });
  }, [key, studentId, router, live]);

  return (
    <div role="status" aria-live="polite" className={className} data-live-refresh>
      {landed ? (
        <Record tone={tone}>Recién actualizado · {formatTime(new Date(landed + offsetMs))}</Record>
      ) : null}
    </div>
  );
}
