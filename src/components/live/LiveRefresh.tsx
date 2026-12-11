"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Record } from "@/components/ui/Eyebrow";
import { formatTime } from "@/lib/format";
import { pollChanges } from "@/lib/live/client";
import type { ChangeKind } from "@/lib/live/types";

/**
 * Keeps a server-rendered page current: polls the change feed and, when something this
 * page shows has changed, asks the server for the page again (router.refresh: the normal
 * loaders, the normal RLS). Then says so, quietly: «Recién actualizado · 10:42 a. m.».
 *
 * `offsetMs` is the request clock minus the real clock (demo time travel), so the time
 * shown is the page's time. Renders nothing until a change lands.
 */
export function LiveRefresh({
  kinds,
  studentId,
  offsetMs = 0,
  className,
}: {
  kinds?: readonly ChangeKind[];
  studentId?: string;
  offsetMs?: number;
  className?: string;
}) {
  const router = useRouter();
  const [landed, setLanded] = useState<Date | null>(null);
  const key = kinds?.join(",") ?? "";

  useEffect(() => {
    const only = key ? (key.split(",") as ChangeKind[]) : undefined;
    return pollChanges({
      kinds: only,
      studentId,
      onChanges: () => {
        router.refresh();
        setLanded(new Date(Date.now() + offsetMs));
      },
    });
  }, [key, studentId, offsetMs, router]);

  return (
    <div role="status" aria-live="polite" className={className} data-live-refresh>
      {landed ? <Record>Recién actualizado · {formatTime(landed)}</Record> : null}
    </div>
  );
}
