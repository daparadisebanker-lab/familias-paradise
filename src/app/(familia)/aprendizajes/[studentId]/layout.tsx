import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { requireConsentedGuardian } from "@/lib/consent/guard";
import { familyStudentExists } from "@/lib/family/queries";

/**
 * Runs above this segment's loading boundary, before anything streams: a student who is
 * not the guardian's own and a missing id answer with a real 404.
 */
export default async function LearningLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success || !(await familyStudentExists(actor, id.data))) notFound();
  return children;
}
