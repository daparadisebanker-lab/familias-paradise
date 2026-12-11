import type { ReactNode } from "react";

import { WorldLayout } from "../../_components/WorldLayout";

/** Futuro lives in the child's stage world: the guard and the world (WorldLayout). */
export default function FutureLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  return (
    <WorldLayout params={params} place="futuro">
      {children}
    </WorldLayout>
  );
}
