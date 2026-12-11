import type { ReactNode } from "react";

import { WorldLayout } from "../../_components/WorldLayout";

/** The child's world itself lives in the child's stage world: the guard and the world (WorldLayout). */
export default function ChildWorldLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  return (
    <WorldLayout params={params} place={null}>
      {children}
    </WorldLayout>
  );
}
