import type { ReactNode } from "react";

import { Eyebrow, Record } from "@/components/ui";

/**
 * Skeleton screen for a route whose feature is not built yet. It proves the route, its
 * guard and its layout; the owning workstream replaces it (docs/ARCHITECTURE.md).
 */
export function Placeholder({
  title,
  tickets,
  children,
}: {
  title: string;
  tickets: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex flex-col gap-4 px-6 py-12">
      <Eyebrow as="h1">En construcción</Eyebrow>
      <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
        {title}
      </p>
      {children ? <div className="text-muted">{children}</div> : null}
      <Record>{tickets}</Record>
    </main>
  );
}
