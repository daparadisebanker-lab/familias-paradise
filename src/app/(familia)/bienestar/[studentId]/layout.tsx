import type { ReactNode } from "react";

import { WorldLayout } from "../../_components/WorldLayout";

/** Bienestar lives in the child's stage world: the guard and the world (WorldLayout). */
export default function BienestarLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  return (
    <WorldLayout params={params} place="bienestar">
      {children}
    </WorldLayout>
  );
}
