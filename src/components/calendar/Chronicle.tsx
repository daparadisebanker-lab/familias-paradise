import Link from "next/link";

import type { ChronicleEntry, ChronicleMonth } from "@/lib/calendar/chronicle";
import { monthLabel } from "@/lib/calendar/month";

import { Record } from "../ui/Eyebrow";
import { DateBlock } from "./DateBlock";

/**
 * «Lo que pasó» · the year behind as one scroll, a month at a time (SW-05). The month stays
 * beside its days on a wide screen. The newest month is open; an older one opens with
 * one tap, so the page never starts as a wall.
 */
export function Chronicle({
  months,
  heading = "Lo que pasó",
  empty,
  liveKinds,
}: {
  months: readonly ChronicleMonth[];
  heading?: string;
  empty: string;
  liveKinds?: string;
}) {
  return (
    <section
      aria-labelledby="lo-que-paso"
      className="flex flex-col gap-6"
      data-chronicle
      data-live-kinds={liveKinds}
    >
      <h2
        id="lo-que-paso"
        className="m-0 font-voice text-38 leading-[1.05] font-semibold tracking-[-0.01em]"
      >
        {heading}
      </h2>
      {months.length === 0 ? <p className="m-0 text-muted">{empty}</p> : null}
      {months.map((m, i) => (
        <details key={m.month} open={i === 0} data-month={m.month} className="group">
          <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 border-t border-night [&::-webkit-details-marker]:hidden">
            <h3 className="m-0 text-24 font-semibold first-letter:uppercase">
              {monthLabel(m.month)}
            </h3>
            <span className="text-14 font-medium underline underline-offset-4">
              <span className="group-open:hidden">Abrir</span>
              <span className="hidden group-open:inline">Cerrar</span>
            </span>
          </summary>
          <ol className="m-0 list-none p-0 lg:pl-24">
            {m.entries.map((e) => (
              <Entry key={e.id} e={e} />
            ))}
          </ol>
        </details>
      ))}
    </section>
  );
}

function Entry({ e }: { e: ChronicleEntry }) {
  const title = e.voice
    ? "m-0 font-voice text-24 leading-[1.2] font-semibold"
    : "m-0 text-16 font-semibold";
  return (
    <li
      data-entry={e.id}
      className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 border-t border-line py-6 tablet:gap-6"
    >
      <DateBlock
        date={e.date}
        end={e.end}
        size="sm"
        surface={e.voice ? "stage" : "paper"}
        weekday
        even
      />
      <div className="flex min-w-0 flex-col gap-1">
        <Record>{e.kind}</Record>
        {e.href ? (
          <Link
            href={e.href}
            prefetch={false}
            className={`${title} flex min-h-[44px] items-center underline decoration-line decoration-1 underline-offset-[6px] transition-state hover:decoration-current`}
          >
            {e.title}
          </Link>
        ) : (
          <p className={title}>{e.title}</p>
        )}
        {e.body ? <p className="m-0 max-w-[60ch] text-14 text-muted">{e.body}</p> : null}
        {e.source ? <Record>{e.source}</Record> : null}
      </div>
    </li>
  );
}
