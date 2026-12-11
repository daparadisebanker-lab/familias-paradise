import type { ReactNode } from "react";

import { Eyebrow } from "@/components/ui";

/**
 * The frame of the student's one-decision pages (talk, decline, withdraw): the eyebrow as
 * the page's h1 and the serif sentence that is the one thing to read; then what happens and
 * the action. One column on a phone; from 1024 px the sentence stands on the left and the
 * explanation and action sit beside it, so a wide screen is not a stretched phone column.
 */
export function Decision({
  eyebrow,
  title,
  status = false,
  children,
}: {
  eyebrow: string;
  title: string;
  /** The title announces a state that just changed (role=status). */
  status?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col pt-8 pb-16 lg:pt-16">
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <div role={status ? "status" : undefined} className="flex flex-col gap-4">
          <Eyebrow as="h1" className="m-0">
            {eyebrow}
          </Eyebrow>
          <p className="m-0 max-w-[18ch] font-voice text-38 leading-[1.1] font-semibold tracking-[-0.02em] text-balance tablet:text-48 tablet:leading-[1.05] lg:text-60 lg:leading-[1]">
            {title}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-6 tablet:max-w-[520px] lg:pt-8">{children}</div>
      </div>
    </main>
  );
}
