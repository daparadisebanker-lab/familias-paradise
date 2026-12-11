import { formatArrival } from "@/lib/family/week";
import { sourceLine } from "@/lib/calendar/events";
import type { EventSource } from "@/lib/calendar/types";
import { limaDateKey, tieShortWords } from "@/lib/format";

import { Eyebrow, Record } from "../ui/Eyebrow";
import { cn } from "../ui/cn";
import { DateBlock, type DateBlockSurface } from "./DateBlock";

const APP_WEEKS: EventSource = { kind: "app", origin: "semanas" };

/**
 * When the next Momento arrives: its date block beside one sentence and the source line.
 * `at` is the delivery instant (`nextMomento` / `nextArrival`), `now` the request clock.
 * Server component.
 */
export function NextMomento({
  at,
  now,
  surface = "paper",
  headingLevel = 2,
  className,
}: {
  at: Date;
  now: Date;
  surface?: DateBlockSurface;
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = `h${headingLevel}` as const;
  return (
    <section
      data-next-momento={limaDateKey(at)}
      className={cn("flex items-start gap-4", className)}
      aria-labelledby="proximo-momento"
    >
      <DateBlock date={limaDateKey(at)} size="md" surface={surface} weekday />
      <div className="flex min-w-0 flex-col gap-2 pt-1">
        <Eyebrow as={Heading} className="m-0">
          <span id="proximo-momento">Próximo Momento</span>
        </Eyebrow>
        <p className="m-0">{tieShortWords(sentence(`Llega ${formatArrival(at, now)}`))}</p>
        <Record>{sourceLine(APP_WEEKS, "familia")}</Record>
      </div>
    </section>
  );
}

/** End a sentence with one full stop: «… 4:00 p. m.» already has it. */
function sentence(text: string): string {
  return text.endsWith(".") ? text : `${text}.`;
}
