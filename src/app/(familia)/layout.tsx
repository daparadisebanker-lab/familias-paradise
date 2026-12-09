import type { ReactNode } from "react";

import { requireConsentedGuardian } from "@/lib/consent/guard";

/**
 * Family area: a signed-in guardian who has completed the consent step (E1-07). Every page
 * and action here also calls requireConsentedGuardian() itself (layouts are cached).
 */
export default async function FamilyLayout({ children }: { children: ReactNode }) {
  await requireConsentedGuardian();
  return children;
}
