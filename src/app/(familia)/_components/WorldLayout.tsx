import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { ChildWorldShell, type WorldPlace } from "@/components/espacios";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import type { Stage } from "@/lib/domain/enums";
import { loadSpaceChild } from "@/lib/family/spaces";

/**
 * The layout of every per-child family route: the guard and the child's stage world. It
 * runs above the segment's loading boundary, before anything streams, so a student who is
 * not the guardian's own and a malformed id answer with a real 404, and the loading skeleton
 * already stands inside the world. One read (the child's name, stage and section), as the
 * guardian.
 */
export async function WorldLayout({
  params,
  place,
  only,
  children,
}: {
  params: Promise<{ studentId: string }>;
  /** The space this route is; null for the world itself (/espacios/[id]). */
  place: WorldPlace | null;
  /** A route that exists in one stage only (Paradise Ascend: Global Secondary). */
  only?: Stage;
  children: ReactNode;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const child = await loadSpaceChild(actor, id.data);
  if (!child || (only && child.stage !== only)) notFound();
  return (
    <ChildWorldShell child={child} place={place} enter={place === null}>
      {children}
    </ChildWorldShell>
  );
}
