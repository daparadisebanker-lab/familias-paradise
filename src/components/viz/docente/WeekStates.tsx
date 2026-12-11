import { countNoun } from "@/lib/viz";
import type { TelarState } from "@/lib/review/figures";

import { StateMark, STATE_LABEL } from "../marks";

const ORDER: TelarState[] = ["sin_momento", "capturado", "borrador", "por_revisar", "aprobado"];

/**
 * This week across a section as five counts, one per state mark, in the order the work
 * goes (sin momento → capturado → borrador → por revisar → aprobada). The same marks as the
 * telar's «Hoy» column, so the two read together. Counts only. On a phone three and two (never
 * four and an orphan); from 600 px as many as fit. Server component.
 */
export function WeekStates({
  counts,
  label,
}: {
  counts: Record<TelarState, number>;
  /** Names the list for screen readers ("Los Momentos de esta semana, por estado"). */
  label: string;
}) {
  return (
    <ul
      aria-label={label}
      className="m-0 grid list-none grid-cols-3 gap-x-4 gap-y-6 p-0 tablet:grid-cols-[repeat(auto-fit,minmax(72px,1fr))]"
    >
      {ORDER.map((s) => {
        const n = counts[s];
        return (
          <li key={s} className="flex min-w-0 flex-col gap-2 border-t border-line pt-3">
            <span
              className={
                n === 0
                  ? "font-voice text-30 leading-none font-semibold text-muted [font-variant-numeric:lining-nums]"
                  : "font-voice text-30 leading-none font-semibold [font-variant-numeric:lining-nums]"
              }
            >
              <span aria-hidden="true">{n}</span>
              <span className="sr-only">
                {countNoun(n, "Momento", "Momentos")}: {STATE_LABEL[s]}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="flex items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase"
            >
              <StateMark state={s} />
              {STATE_LABEL[s]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
