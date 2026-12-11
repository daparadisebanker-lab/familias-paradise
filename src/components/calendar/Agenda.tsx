import type { ReactNode } from "react";

import { eventSourceLine, eventTime, upcoming } from "@/lib/calendar/events";
import { EVENT_KIND_LABEL, type CalendarEvent, type SourceAudience } from "@/lib/calendar/types";

import { Eyebrow, Record } from "../ui/Eyebrow";
import { cn } from "../ui/cn";
import { DateBlock } from "./DateBlock";
import { KindMark } from "./KindMark";

/**
 * «Lo que viene»: the next dates, each a date block with its kind, its title and its source
 * line. A column in a narrow container (block beside the words), a row of columns from 600 px
 * of container (block above the words). The Momento sits on the stage tint; every other date
 * on paper. Server component: pass every event for the viewer; it keeps what is still ahead
 * at `now` (src/lib/calendar `upcoming`).
 */
export function Agenda({
  events,
  audience,
  now,
  limit = 4,
  heading = "Lo que viene",
  headingLevel = 2,
  empty,
  className,
}: {
  events: readonly CalendarEvent[];
  /** Who reads it: families never see the names of the school's internal documents. */
  audience: SourceAudience;
  /** The request clock's now (demo time travel included). */
  now: Date;
  limit?: number;
  heading?: string;
  headingLevel?: 2 | 3;
  /** What to say when nothing is ahead. */
  empty?: ReactNode;
  className?: string;
}) {
  const next = upcoming(events, now, limit);
  const Heading = `h${headingLevel}` as const;
  return (
    <section className={cn("@container flex min-w-0 flex-col gap-4", className)}>
      <Eyebrow as={Heading} className="m-0">
        {heading}
      </Eyebrow>
      {next.length === 0 ? (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <p className="m-0 text-muted">Todavía no hay fechas próximas registradas.</p>
          {empty ? <div className="text-14 text-muted">{empty}</div> : null}
        </div>
      ) : (
        <ol
          className={cn(
            "m-0 grid list-none gap-6 p-0",
            next.length >= 2 && "@min-[600px]:grid-cols-2",
            next.length >= 3 && "@min-[900px]:grid-cols-3",
            next.length >= 4 && "@min-[1100px]:grid-cols-4",
          )}
        >
          {next.map((e) => (
            <AgendaItem key={e.id} event={e} audience={audience} />
          ))}
        </ol>
      )}
    </section>
  );
}

function AgendaItem({ event, audience }: { event: CalendarEvent; audience: SourceAudience }) {
  const time = eventTime(event);
  return (
    <li
      data-kind={event.kind}
      className="flex min-w-0 items-start gap-4 border-t border-line pt-4 @min-[600px]:flex-col"
    >
      <DateBlock
        date={event.date}
        end={event.end}
        size="md"
        surface={event.kind === "momento" ? "stage" : "paper"}
        weekday
        label={time ?? undefined}
        even
      />
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase">
          <KindMark kind={event.kind} />
          {EVENT_KIND_LABEL[event.kind]}
        </div>
        <p className="m-0 font-medium">{event.title}</p>
        {event.body ? (
          <p className="m-0 max-w-[60ch] text-14 leading-[1.45] text-pretty text-muted">
            {event.body}
          </p>
        ) : null}
        <Record>{eventSourceLine(event, audience)}</Record>
      </div>
    </li>
  );
}
