import type { ReactNode } from "react";

import { Eyebrow, Record } from "./Eyebrow";

/** Divider on top, record label, one sans sentence ("Lo que hay detrás"). */
export function DataRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-t border-line pt-3">
      <Record>{label}</Record>
      <div>{children}</div>
    </div>
  );
}

/** A titled group of data rows (three at most on a family screen). */
export function DataSection({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 px-6 pt-12">
      <Eyebrow as="h2">{eyebrow}</Eyebrow>
      {children}
    </section>
  );
}
