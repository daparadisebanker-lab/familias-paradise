import type { ReactNode } from "react";

import type { MonthDay, MonthMark } from "@/lib/academics/attendance";
import type { MonthGrid } from "@/lib/academics/figures";

import { cn } from "../../ui/cn";

/**
 * Bienestar · «El mes en el aula»: the month's school days, Monday to Friday, one mark per
 * day under its date. A day in class is a full night bar; a late arrival a shorter bar;
 * an absence an outline (solid with justification, dashed without); a day not recorded a
 * small dot; a holiday or a day without classes a hairline; days to come a dotted base.
 * Shape carries the meaning, never colour, and nothing here is a warning.
 *
 * Decorative (aria-hidden): the Figure around it carries the caption, the counts in words
 * and a hidden table of every day. Server component, HTML and CSS only.
 */
export function AttendanceMonth({ grid, className }: { grid: MonthGrid; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex min-w-0 flex-col gap-1", className)}>
      <div className="grid grid-cols-5 gap-1">
        {["Lun", "Mar", "Mié", "Jue", "Vie"].map((d) => (
          <div
            key={d}
            className="text-center font-mono text-11 leading-4 tracking-[0.06em] text-muted uppercase"
          >
            {d}
          </div>
        ))}
      </div>
      {grid.weeks.map((week, i) => (
        <div key={i} className="grid grid-cols-5 gap-1 border-t border-line pt-2 pb-1">
          {week.map((d, j) => (
            <div key={j} className="flex min-h-[44px] flex-col items-center gap-1">
              {d ? (
                <>
                  <span className="font-mono text-11 leading-4 text-muted tabular-nums">
                    {Number(d.day.slice(8))}
                  </span>
                  <DayMark mark={d.mark} />
                </>
              ) : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** One day's mark, 8 × 20 px box. */
export function DayMark({ mark }: { mark: MonthMark }): ReactNode {
  const box = "flex h-[20px] w-2 items-end justify-center";
  switch (mark) {
    case "presente":
      return (
        <span className={box}>
          <span className="block h-[20px] w-2 rounded-[1px] bg-night" />
        </span>
      );
    case "tardanza":
      return (
        <span className={box}>
          <span className="block h-3 w-2 rounded-[1px] bg-night" />
        </span>
      );
    case "falta_justificada":
      return (
        <span className={box}>
          <span className="block h-[20px] w-2 rounded-[1px] border border-night" />
        </span>
      );
    case "falta":
      return (
        <span className={box}>
          <span className="block h-[20px] w-2 rounded-[1px] border border-dashed border-night" />
        </span>
      );
    case "sin_registro":
      return (
        <span className={box}>
          <span className="mb-[2px] block size-1 rounded-[1px] bg-muted" />
        </span>
      );
    case "por_venir":
      return (
        <span className={box}>
          <span className="block w-2 border-b border-dotted border-muted" />
        </span>
      );
    default:
      // feriado, sin_clases: a hairline.
      return (
        <span className={box}>
          <span className="block w-2 border-b border-line" />
        </span>
      );
  }
}

/** Spanish names of the marks (legend and hidden table). */
export const DAY_MARK_LABEL: Record<MonthMark, string> = {
  presente: "En clase",
  tardanza: "Llegó tarde",
  falta_justificada: "Faltó, con justificación",
  falta: "Faltó, sin justificación",
  sin_registro: "Sin registro",
  por_venir: "Por venir",
  feriado: "Feriado",
  sin_clases: "Sin clases",
  fin_de_semana: "Fin de semana",
  clase: "Día de clases",
};

/** The legend: only the marks this month draws. */
export function AttendanceLegend({
  days,
  className,
}: {
  days: readonly MonthDay[];
  className?: string;
}) {
  const order: MonthMark[] = [
    "presente",
    "tardanza",
    "falta_justificada",
    "falta",
    "sin_registro",
    "feriado",
    "sin_clases",
    "por_venir",
  ];
  const present = new Set(days.map((d) => d.mark));
  return (
    <ul
      aria-label="Leyenda"
      className={cn("m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0", className)}
    >
      {order
        .filter((m) => present.has(m))
        .map((m) => (
          <li
            key={m}
            className="flex min-h-[20px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase"
          >
            <span aria-hidden="true" className="flex w-6 shrink-0 items-center justify-center">
              <DayMark mark={m} />
            </span>
            {DAY_MARK_LABEL[m]}
          </li>
        ))}
    </ul>
  );
}
