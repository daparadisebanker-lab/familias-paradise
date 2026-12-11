import type { CSSProperties } from "react";

import { cn } from "@/components/ui/cn";
import { STAGE_LABEL } from "@/lib/domain/enums";
import type { EquitySection } from "@/lib/insights/figures";
import type { StageAttr } from "@/lib/viz";

/**
 * Equidad as marks (VISUAL_VISION §6): one small square per student of the section, the
 * students who have gone two school weeks or more without a window drawn first, as a night
 * outline; the rest of the section as hairline-coloured squares. Anonymous by construction:
 * nothing here says who. The count is written beside the marks ("1 de 18"). Server component.
 */
export function EquityMarks({
  sections,
  label,
}: {
  /** Sections in the school's order (`equitySections`). */
  sections: EquitySection[];
  /** Names the list for screen readers. */
  label: string;
}) {
  return (
    <ul aria-label={label} className="m-0 flex list-none flex-col p-0">
      {sections.map((s) => (
        <li key={s.section_id} className="flex flex-col gap-2 border-t border-line py-3">
          <span className="flex items-baseline justify-between gap-4">
            <span className="flex min-w-0 items-center gap-2">
              <StageTag stage={s.stage.replace("_", "-") as StageAttr} />
              <span className="text-14 leading-[1.2] font-medium">
                {s.label}
                <span className="sr-only"> · {STAGE_LABEL[s.stage]}</span>
              </span>
            </span>
            <span className="shrink-0 text-14 font-medium tabular-nums">
              {s.without === 0 ? (
                <span className="text-muted">Ninguno</span>
              ) : (
                <>
                  {s.without} de {s.enrolled}
                </>
              )}
              <span className="sr-only">
                {" "}
                {s.without === 1 ? "estudiante" : "estudiantes"} con dos semanas o más sin Momento
              </span>
            </span>
          </span>
          <span aria-hidden="true" className="flex flex-wrap gap-1">
            {Array.from({ length: s.enrolled }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "block size-[10px] shrink-0 rounded-mark",
                  i < s.without ? "border-2 border-night" : "bg-line",
                )}
              />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The two marks of the equity figure, explained (same type as the shared Legend). */
export function EquityLegend() {
  const item =
    "flex min-h-[16px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase";
  return (
    <ul aria-label="Leyenda" className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0">
      <li className={item}>
        <span aria-hidden="true" className="block size-[10px] rounded-mark border-2 border-night" />
        Dos semanas o más sin Momento
      </li>
      <li className={item}>
        <span aria-hidden="true" className="block size-[10px] rounded-mark bg-line" />
        Resto de la sección
      </li>
    </ul>
  );
}

/** The school's stage mark (a square with its lower-right quarter stepped), 10 px. */
export function StageTag({ stage, style }: { stage: StageAttr; style?: CSSProperties }) {
  return (
    <span data-stage={stage} className="flex shrink-0" style={style}>
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 100 100"
        className="block size-[10px] fill-stage"
      >
        <path d="M0 0H100V74.7H50V100H0Z" />
      </svg>
    </span>
  );
}
