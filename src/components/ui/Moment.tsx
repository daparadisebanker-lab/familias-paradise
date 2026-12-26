import type { ReactNode } from "react";

import { Eyebrow, Record } from "./Eyebrow";

/** Divider, who says it (sans 14/500) on the left, when (record) on the right. */
export function SignatureRow({ who, when }: { who: ReactNode; when: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
      <div className="text-14 font-medium">{who}</div>
      <Record className="shrink-0">{when}</Record>
    </div>
  );
}

/** What the tutor observed: serif 600 at 30 px, signed and dated. */
export function Moment({
  children,
  signedBy,
  date,
  eyebrow = "El momento",
}: {
  children: ReactNode;
  signedBy: ReactNode;
  date: ReactNode;
  eyebrow?: string;
}) {
  return (
    <section className="flex flex-col gap-4 px-6 pt-12">
      <Eyebrow as="h2">{eyebrow}</Eyebrow>
      <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
        {children}
      </p>
      <SignatureRow who={signedBy} when={date} />
    </section>
  );
}
