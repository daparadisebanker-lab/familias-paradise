import Link from "next/link";

import { cn, Eyebrow, Record } from "@/components/ui";
import { ArrowCircle, Pill } from "@/components/vivo";
import type { TodayLine } from "@/lib/family/today";

const LIVE: Record<TodayLine["kind"], string> = {
  mensaje: "mensaje caso",
  horario: "horario",
  fecha: "evento",
};

/** Inicio's «Hoy»: a short list, one line per record that matters today. Nothing, no block. */
export function Today({ lines, className }: { lines: readonly TodayLine[]; className?: string }) {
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
          <ul className="m-0 grid list-none gap-2 p-0 lg:grid-cols-2">
            {lines.map((l) => (
              <li
                key={`${l.kind}-${l.id}`}
                data-line={l.kind}
                data-live-kinds={LIVE[l.kind]}
                className="rounded-block surface-paper px-4"
              >
                <Link
                  href={l.href}
                  prefetch={false}
                  className="grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3 no-underline underline-offset-4 hover:underline"
                >
                  <span className="flex min-w-0 flex-col items-start gap-1">
                    {l.waits ? <Pill>{l.label}</Pill> : <Record>{l.label}</Record>}
                    <span className="font-medium">{l.text}</span>
                  </span>
                  <ArrowCircle />
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
