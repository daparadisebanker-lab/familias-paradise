import type { ReactNode } from "react";

import { Eyebrow, SignatureRow, cn } from "@/components/ui";
import type { MomentWords } from "@/lib/admission/model";
import { tieShortWords } from "@/lib/format";

/**
 * The first Momento: what the school saw in the visit. The same component on the family's
 * page and beside the person who writes it, so what is approved is what is read. An empty
 * part shows its place only while it is being written (`draft`).
 */
export function FirstMoment({
  words,
  child,
  author,
  day,
  draft = false,
}: {
  words: MomentWords;
  child: string;
  author: string;
  day: string;
  draft?: boolean;
}) {
  const part = (text: string | null, hint: string, tone = "text-muted"): ReactNode =>
    text?.trim() ? text : draft ? <span className={tone}>{hint}</span> : null;
  const said = part(words.childWords, draft ? "Sus palabras, si las hubo" : "");
  return (
    <div className="flex min-w-0 flex-col gap-8 lg:gap-12" data-first-moment>
      <section className="flex flex-col gap-4">
        <Eyebrow as="h2">Lo que vimos</Eyebrow>
        <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] lg:text-38">
          {part(words.moment, "Lo que hizo, cuándo y con qué")}
        </p>
        <SignatureRow who={author} when={day} />
      </section>
      {said ? (
        <section className="flex flex-col gap-3 rounded-panel surface-paper p-6 lg:p-8">
          <Eyebrow as="h2">En sus palabras</Eyebrow>
          <blockquote className="m-0">
            <p className="hang-quote m-0 font-voice text-24 leading-[1.2] font-medium [overflow-wrap:anywhere] italic lg:text-30">
              «{said}»
            </p>
          </blockquote>
        </section>
      ) : null}
      <section className="flex flex-col gap-3 border-t border-line pt-6">
        <Eyebrow as="h2">Lo que hay detrás</Eyebrow>
        <p className="m-0 max-w-[60ch] text-20 leading-[1.4] [overflow-wrap:anywhere]">
          {part(words.behind, `Lo que esto muestra de ${child}`)}
        </p>
      </section>
      <section className="flex flex-col gap-3 rounded-panel surface-night p-6 text-on-night lg:p-8">
        <Eyebrow as="h2" tone="on-night">
          Para conversar en casa
        </Eyebrow>
        <p
          className={cn(
            "hang-quote m-0 font-voice text-30 leading-[1.08] font-medium tracking-[-0.01em] [overflow-wrap:anywhere] italic lg:text-38",
          )}
        >
          «
          {words.question.trim()
            ? tieShortWords(words.question)
            : part(null, "Una pregunta", "text-on-night-muted")}
          »
        </p>
        <p className="m-0 text-on-night-muted">Pregunte y espere. No le dé la respuesta.</p>
      </section>
    </div>
  );
}
