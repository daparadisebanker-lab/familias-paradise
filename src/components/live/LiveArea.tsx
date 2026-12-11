import "server-only";

import { headers } from "next/headers";
import type { ReactNode } from "react";

import type { Actor } from "@/lib/db";
import { isLiveView } from "@/lib/demo/link";
import { LIVE_VIEW_HEADER } from "@/lib/demo/views";
import { isDemo } from "@/lib/env";
import { changesSince } from "@/lib/live/changes";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

import { LiveProvider } from "./LiveProvider";

/**
 * The live layer of an area (family layout, staff shell, student layout): the feed's cursor
 * at render time, the page's clock offset and, in the live demo only, which view this
 * window is (the proxy's `x-fp-live-view`, set only in demo mode; see src/lib/demo/views.ts).
 */
export async function LiveArea({
  actor,
  statusClassName,
  children,
}: {
  actor: Actor;
  statusClassName?: string;
  children: ReactNode;
}) {
  const [page, clock] = await Promise.all([changesSince(actor, null), requestClock()]);
  const view = await liveViewOfRequest();
  return (
    <LiveProvider
      cursor={page.cursor}
      offsetMs={clockOffsetMs(clock.now())}
      view={view}
      statusClassName={statusClassName}
    >
      {children}
    </LiveProvider>
  );
}

/** The live demo view of this request (demo mode only; null otherwise). */
export async function liveViewOfRequest(): Promise<"docente" | "familia" | null> {
  if (!isDemo()) return null;
  const header = (await headers()).get(LIVE_VIEW_HEADER);
  return isLiveView(header) ? header : null;
}
