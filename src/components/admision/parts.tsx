import Image from "next/image";
import type { ReactNode } from "react";

import { Record, cn } from "@/components/ui";
import { PHOTOS } from "@/content/photos";
import { schoolPath } from "@/lib/admission/model";
import { STAGE_ATTR, STAGE_LABEL, STAGES, type Stage } from "@/lib/domain/enums";
import { tieShortWords } from "@/lib/format";

/**
 * The window of an invitation: the school through its panes, and under it the child's name on
 * the stage's colour. The shutters open over it once, after the press.
 */
export function InvitationHero({
  stage,
  eyebrow,
  name,
  line,
  record,
  opening,
}: {
  stage: Stage;
  eyebrow: string;
  name: string;
  line: string;
  record: string;
  opening: boolean;
}) {
  const photo = PHOTOS["campus-03-glorieta"];
  return (
    <header
      data-stage={STAGE_ATTR[stage]}
      className="fp-window relative flex flex-col overflow-hidden rounded-panel bg-stage-tint text-night lg:min-h-[min(720px,calc(100dvh-96px))]"
    >
      <div className="relative h-[240px] overflow-hidden bg-stage-tint lg:h-auto lg:flex-1">
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          preload
          sizes="(min-width: 1024px) 480px, 100vw"
          className="object-cover"
          style={{ objectPosition: photo.focus }}
        />
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-ground"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-ground"
        />
      </div>
      <span aria-hidden="true" className="h-2 shrink-0 bg-stage" />
      <div className="flex flex-col gap-3 p-6 lg:p-8">
        <p className="m-0 text-14 font-medium">{eyebrow}</p>
        <h1 className="m-0 font-voice text-76 leading-[0.95] font-semibold tracking-[-0.03em] [overflow-wrap:anywhere]">
          {name}
        </h1>
        <p className="m-0 font-voice text-24 leading-[1.15] font-medium">{tieShortWords(line)}</p>
        <Record tone="inherit">{record}</Record>
      </div>
      {opening ? (
        <>
          <span
            aria-hidden="true"
            className="shutter-l pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-night bg-(image:--pattern-night)"
          />
          <span
            aria-hidden="true"
            className="shutter-r pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-night bg-(image:--pattern-night)"
          />
        </>
      ) : null}
    </header>
  );
}

export function Block({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4", className)}>
      <h2 className="m-0 font-voice text-30 leading-[1.1] font-semibold tracking-[-0.01em] lg:text-38">
        {tieShortWords(title)}
      </h2>
      {children}
    </section>
  );
}

/** The school from this child's first grade to the last: one step per grade, rising. */
export function SchoolPath({
  child,
  stage,
  level,
  entryYear,
}: {
  child: string;
  stage: Stage;
  level: number;
  entryYear: number;
}) {
  const steps = schoolPath(stage, level, entryYear);
  const first = steps.find((s) => s.year !== null)!;
  const last = steps.at(-1)!;
  return (
    <div className="flex flex-col gap-6 rounded-panel surface-paper p-6 lg:p-8" data-path>
      <div aria-hidden="true" className="flex h-[128px] items-end gap-2">
        {STAGES.map((s) => (
          <div
            key={s}
            data-stage={STAGE_ATTR[s]}
            className="flex items-end gap-1"
            style={{ flex: steps.filter((x) => x.stage === s).length }}
          >
            {steps.map((x, i) =>
              x.stage === s ? (
                <span
                  key={x.label}
                  className={cn(
                    "min-w-0 flex-1 rounded-mark",
                    x.year === null ? "border border-line" : "bg-stage",
                  )}
                  style={{ height: 24 + i * 8 }}
                />
              ) : null,
            )}
          </div>
        ))}
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0 text-14">
        {STAGES.map((s) => (
          <li key={s} data-stage={STAGE_ATTR[s]} className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="size-2 rounded-mark bg-stage" />
            {STAGE_LABEL[s]}
          </li>
        ))}
      </ul>
      <p className="m-0 max-w-[52ch] text-muted">
        {last.year === first.year
          ? `Si ${child} empieza en ${first.label} en ${first.year}, ese mismo año termina la secundaria.`
          : `Si ${child} empieza en ${first.label} en ${first.year}, termina la secundaria en ${last.year}. Un solo camino, y cada año empieza donde terminó el anterior.`}
      </p>
    </div>
  );
}

/** One window open, the rest still closed: this Momento is the first of many. */
export function FridayWindows() {
  return (
    <div aria-hidden="true" className="flex gap-2">
      {Array.from({ length: 8 }, (_, i) => (
        <span
          key={i}
          className={cn(
            "relative block aspect-[4/5] min-w-0 flex-1 rounded-mark",
            i === 0 ? "bg-stage" : "bg-night",
          )}
        >
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ground" />
          <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ground" />
        </span>
      ))}
    </div>
  );
}
