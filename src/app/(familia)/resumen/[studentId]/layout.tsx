import type { ReactNode } from "react";

import { WorldLayout } from "../../_components/WorldLayout";

/** Resumen del bimestre lives in the child's stage world: the guard and the world (WorldLayout). */
export default function SummaryLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  return (
    <WorldLayout params={params} place="resumen">
      {children}
    </WorldLayout>
  );
}
