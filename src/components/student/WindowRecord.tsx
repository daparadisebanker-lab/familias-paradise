import { Eyebrow, Record, SignatureRow, cn } from "@/components/ui";
import { PDP_LABEL } from "@/lib/domain/enums";
import type { StudentWindow } from "@/lib/student/figures";

/**
 * One delivered window as the student reads it: their words in the serif (they are the
 * author), the tutor's line in the sans, the family question, the «detrás» rows when asked
 * for, and who wrote it. Used by «Mi hilo» (the reading column) and by the window's page.
 */
export function WindowRecord({
  w,
  heading = "h2",
  behind = false,
  size = "list",
  className,
}: {
  w: StudentWindow;
  heading?: "h1" | "h2" | "h3";
  /** Show the «Lo que hay detrás» rows (the window's page). */
  behind?: boolean;
  /** `list` (30 px moment) or `page` (38 px, from 48 px on wide screens). */
  size?: "list" | "page";
  className?: string;
}) {
  const id = `sem-${w.week}`;
  const lane = w.variant === "dificil" ? "Semana difícil" : w.pdp ? PDP_LABEL[w.pdp] : null;
  return (
    <article id={id} aria-labelledby={`${id}-t`} className={cn("flex flex-col gap-4", className)}>
      <Eyebrow as={heading} className="m-0 scroll-mt-6">
        <span id={`${id}-t`}>
          {w.weekLabel}
          {lane ? ` · ${lane}` : ""}
        </span>
      </Eyebrow>
      {w.moment ? (
        <p
          className={cn(
            "m-0 font-voice leading-[1.15] font-semibold tracking-[-0.01em]",
            size === "page" ? "text-38 lg:text-48 lg:leading-[1.05]" : "text-30",
          )}
        >
          {w.moment}
        </p>
      ) : null}
      {w.tutorLine ? (
        <p className="m-0 text-16">
          <span className="sr-only">Línea de su tutoría: </span>
          {w.tutorLine}
        </p>
      ) : null}
      {w.question ? (
        <p className="m-0 font-voice text-20 leading-[1.3] font-semibold">
          <span className="sr-only">Pregunta: </span>
          {w.question}
        </p>
      ) : null}
      {behind && w.behind.length > 0 ? (
        <dl className="m-0 flex flex-col gap-3 pt-2">
          {w.behind.map((b, i) => (
            <div key={i} className="flex flex-col gap-1 border-t border-line pt-3">
              <dt>
                <Record>{b.label}</Record>
              </dt>
              <dd className="m-0">{b.text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <SignatureRow
        who={w.mine ? "Escrita por usted" : (w.author ?? "Tutoría")}
        when={w.weekLabel}
      />
    </article>
  );
}
