import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { loadAscend } from "@/lib/ascend/queries";
import { requireConsentedGuardian } from "@/lib/consent/guard";

/**
 * Runs above this segment's loading boundary, before anything streams: a student who is not
 * the guardian's own, a missing id and a child outside Global Secondary (no Paradise Ascend)
 * answer with a real 404.
 */
export default async function AscendLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success || !(await loadAscend(actor, id.data))) notFound();
  return children;
}
