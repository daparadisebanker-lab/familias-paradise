import type { ReactNode } from "react";

import { WorldLayout } from "../../_components/WorldLayout";

/** Paradise Ascend (Global Secondary only) lives in the child's stage world: the guard and the world (WorldLayout). */
export default function AscendLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  return (
    <WorldLayout params={params} place="futuro" only="global_secondary">
      {children}
    </WorldLayout>
  );
}
