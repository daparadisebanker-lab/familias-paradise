import { sourceLine } from "@/lib/calendar/events";
import type { EventSource } from "@/lib/calendar/types";
import { formatArrival } from "@/lib/family/week";
import { formatLongDate, limaDateKey, tieShortWords } from "@/lib/format";

import { Eyebrow, Record } from "@/components/ui/Eyebrow";
import { cn } from "@/components/ui/cn";

import { BigDay } from "./parts";

const APP_WEEKS: EventSource = { kind: "app", origin: "semanas" };

/**
 * 3. «Próximo Momento» as a giant day numeral (DESIGN_GUIDE §15): the same facts as
 * calendar/NextMomento (the delivery day the app schedules, one sentence, the source line),
 * drawn the «vivo» way for Inicio and the child's world. The compact date block stays for the
 * calendar and anywhere the vivo kit's CSS should not load. Server component.
 */
export function NextMomentoDay({
  at,
  now,
  headingLevel = 2,
  className,
}: {
  at: Date;
  now: Date;
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = `h${headingLevel}` as const;
  const day = limaDateKey(at);
  const text = `Llega ${formatArrival(at, now)}`;
  return (
    <section
      data-next-momento={day}
      className={cn("min-w-0", className)}
      aria-labelledby="proximo-momento"
    >
      <BigDay date={day} spoken={formatLongDate(at)}>
        <Eyebrow as={Heading} className="m-0">
          <span id="proximo-momento">Próximo Momento</span>
        </Eyebrow>
        <p className="m-0">{tieShortWords(text.endsWith(".") ? text : `${text}.`)}</p>
        <Record>{sourceLine(APP_WEEKS, "familia")}</Record>
      </BigDay>
    </section>
  );
}
