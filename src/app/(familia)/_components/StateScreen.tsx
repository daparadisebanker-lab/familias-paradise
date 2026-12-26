import type { ReactNode } from "react";

import { Eyebrow } from "@/components/ui";
import { tieShortWords } from "@/lib/format";

/**
 * A family-screen state in the product voice (E6-09): record eyebrow, one serif sentence at
 * 38 px, one line of help, at most one action. The page's h1.
 */
export function StateScreen({
  eyebrow,
  title,
  children,
  action,
  role,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <section role={role} className="flex flex-col gap-4 px-6 pt-16">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1 className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
        {tieShortWords(title)}
      </h1>
      {children ? (
        <p className="m-0 text-muted">
          {typeof children === "string" ? tieShortWords(children) : children}
        </p>
      ) : null}
      {action ? (
        <div className="flex flex-col gap-3 pt-4" data-print="hide">
          {action}
        </div>
      ) : null}
    </section>
  );
}
