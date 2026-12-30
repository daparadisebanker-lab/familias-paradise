import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { requireConsentedGuardian } from "@/lib/consent/guard";
import { loadLunchChildren } from "@/lib/honest/family";

/** Above the loading boundary: a child who is not the guardian's own answers a real 404. */
export default async function LunchChildLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const { studentId } = await params;
  if (!(await loadLunchChildren(actor)).some((c) => c.id === studentId)) notFound();
  return children;
}
