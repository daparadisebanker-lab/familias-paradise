import type { ReactNode } from "react";

import { WorldLayout } from "../../_components/WorldLayout";

/** The year thread lives in the child's stage world: the guard and the world (WorldLayout). */
export default function ThreadLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  return (
    <WorldLayout params={params} place="hilo">
      {children}
    </WorldLayout>
  );
}
