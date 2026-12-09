import type { ReactNode } from "react";

import { Eyebrow, Record } from "./Eyebrow";

/** Full-bleed night: where reading ends and the conversation at home begins. One per screen. */
export function NightBlock({
  eyebrow,
  question,
  guidance,
  footnote,
  quoted = true,
}: {
  eyebrow: string;
  question: string;
  guidance?: ReactNode;
  footnote?: ReactNode;
  /** Questions go in «comillas»; Early Years home tasks do not. */
  quoted?: boolean;
}) {
  return (
    <section className="mt-12 flex flex-col gap-4 bg-night px-6 py-12 text-on-night">
      <Eyebrow as="h2" tone="on-night">
        {eyebrow}
      </Eyebrow>
      <p className="m-0 font-voice text-38 leading-[1.08] font-medium tracking-[-0.01em] italic">
        {quoted ? `«${question}»` : question}
      </p>
      {guidance ? <div className="text-16 text-on-night-muted">{guidance}</div> : null}
      {footnote ? <Record tone="on-night">{footnote}</Record> : null}
    </section>
  );
}
