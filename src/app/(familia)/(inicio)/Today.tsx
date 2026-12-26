import Link from "next/link";

import { cn, Eyebrow, Record } from "@/components/ui";
import { ArrowCircle, Pill } from "@/components/vivo";
import type { TodayLine } from "@/lib/family/today";

const LIVE: Record<TodayLine["kind"], string> = {
  mensaje: "mensaje caso",
  ficha: "",
  horario: "horario",
  fecha: "evento",
};

/** Inicio's «Hoy»: a short list, one line per record that matters today. Nothing, no block. */
export function Today({ lines, className }: { lines: readonly TodayLine[]; className?: string }) {
  // On a phone the timetables stand two by two; an odd last one takes the whole row.
  const hours = lines.filter((l) => l.kind === "horario");
  const alone = hours.length % 2 === 1 ? hours.at(-1)?.id : undefined;
  return (
    <section
      aria-label="Hoy"
      data-today
      data-live-kinds="mensaje caso horario evento"
      className={cn("flex flex-col gap-2", lines.length > 0 && className)}
    >
      {lines.length ? (
        <>
          <Eyebrow as="h2">Hoy</Eyebrow>
          <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
            {lines.map((l) => (
              <li
                key={`${l.kind}-${l.id}`}
                data-line={l.kind}
                data-live-kinds={LIVE[l.kind]}
                className={cn(
                  "min-w-0 rounded-block surface-paper px-4",
                  (l.kind !== "horario" || l.id === alone) && "max-lg:col-span-2",
                )}
              >
                <Link
                  href={l.href}
                  prefetch={false}
                  className="grid h-full grid-cols-[minmax(0,1fr)_auto] items-start gap-4 py-3 no-underline underline-offset-4 hover:underline lg:items-center"
                >
                  <span className="flex min-w-0 flex-col items-start gap-1">
                    {l.waits ? <Pill>{l.label}</Pill> : <Record>{l.label}</Record>}
                    <span
                      className={cn(
                        "font-medium",
                        l.kind === "horario" && "max-tablet:text-14 max-tablet:leading-[1.35]",
                      )}
                    >
                      {l.text}
                    </span>
                  </span>
                  <ArrowCircle className={l.kind === "horario" ? "max-lg:hidden" : undefined} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
