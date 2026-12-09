import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { isDemo } from "@/lib/env";

/** Demo tools. A hard 404 unless FAMILIAS_DEMO=1 (src/proxy.ts refuses first). */
export default function DevLayout({ children }: { children: ReactNode }) {
  if (!isDemo()) notFound();
  return children;
}
