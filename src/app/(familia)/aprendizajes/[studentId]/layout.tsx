import type { ReactNode } from "react";

import { WorldLayout } from "../../_components/WorldLayout";

/** Aprendizajes lives in the child's stage world: the guard and the world (WorldLayout). */
export default function LearningLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  return (
    <WorldLayout params={params} place="aprendizajes">
      {children}
    </WorldLayout>
  );
}
