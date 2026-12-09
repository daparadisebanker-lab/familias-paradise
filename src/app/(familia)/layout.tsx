import type { ReactNode } from "react";

import { requireGuardian } from "@/lib/auth/guards";

/** Family area. Every page here also calls requireGuardian() itself (layouts are cached). */
export default async function FamilyLayout({ children }: { children: ReactNode }) {
  await requireGuardian();
  return children;
}
