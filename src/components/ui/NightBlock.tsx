import type { ReactNode } from "react";

import { tieShortWords } from "@/lib/format";

import { Eyebrow, Record } from "./Eyebrow";
import { cn } from "./cn";

/**
 * Full-bleed night: where reading ends and the conversation at home begins. One per screen.
 * The serif follows the voice rule (DESIGN_GUIDE §2): something said or asked is italic in
 * «comillas» (the dinner question); something asserted is roman (a home task, the pattern
 * a tutor saw in the thread). `voice` defaults from `quoted`.
 */
export function NightBlock({
  eyebrow,
  question,
  guidance,
  footnote,
  quoted = true,
  voice = quoted ? "said" : "asserted",
}: {
  eyebrow: string;
  question: string;
  guidance?: ReactNode;
  footnote?: ReactNode;
  /** Questions go in «comillas»; Early Years home tasks and thread patterns do not. */
  quoted?: boolean;
  voice?: "said" | "asserted";
}) {
  const said = voice === "said";
  return (
    <section
      data-print="night"
      className="mt-12 flex flex-col gap-3 surface-night px-6 py-12 text-on-night"
    >
      <Eyebrow as="h2" tone="on-night">
        {eyebrow}
      </Eyebrow>
      <p
        className={cn(
          "m-0 font-voice text-38 leading-[1.08] font-medium tracking-[-0.01em]",
          said && "italic",
          quoted && (said ? "hang-quote" : "hang-quote-roman"),
        )}
      >
        {/* A display line: a lone «Y» or «a» never ends a line (words unchanged). */}
        {tieShortWords(quoted ? `«${question}»` : question)}
      </p>
      {guidance ? <div className="pt-1 text-16 text-on-night-muted">{guidance}</div> : null}
      {footnote ? <Record tone="on-night">{footnote}</Record> : null}
    </section>
  );
}
