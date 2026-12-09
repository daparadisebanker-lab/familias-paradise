import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { requireConsentedGuardian } from "@/lib/consent/guard";
import { familyWindowExists } from "@/lib/family/queries";

/**
 * Runs above this segment's loading boundary, before anything streams: another family's
 * window and a missing id answer with a real 404 (same response for both), not a 200 that
 * later shows the not-found screen.
 */
export default async function WindowLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success || !(await familyWindowExists(actor, id.data))) notFound();
  return children;
}
