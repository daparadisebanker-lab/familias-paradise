import { cn } from "@/components/ui";
import { Steps } from "@/components/viz";
import {
  ASCEND_ROUTE_LABEL,
  ASCEND_ROUTES,
  ASCEND_STAGE_GRADES,
  ASCEND_STAGE_LABEL,
  ASCEND_STAGES,
  type AscendRoute,
  type AscendStep,
} from "@/lib/ascend/model";
import { numberWord } from "@/lib/format";

/**
 * Paradise Ascend in counts, for the tutor's section and for coordination and leadership:
 * students per step (grouped by the four stages, so each group stays a short stepped path)
 * and per route, in whole numbers. The routes are always in the same order and never ranked;
 * a count says how many students have something recorded, never how well they are doing.
 */
const UNIT = { one: "estudiante", other: "estudiantes" };

export function AscendStepCounts({
  steps,
  byStep,
  of,
  className,
}: {
  steps: readonly AscendStep[];
  byStep: Record<string, number>;
  /** Students on the path: what a full bar stands for. */
  of: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-x-8 gap-y-8 tablet:grid-cols-2 xl:grid-cols-4",
        className,
      )}
    >
      {ASCEND_STAGES.map((stage) => {
        const mine = steps.filter((s) => s.stage === stage);
        if (mine.length === 0) return null;
        return (
          <div key={stage} className="@container flex min-w-0 flex-col gap-2">
            <h3 className="m-0 font-mono text-11 leading-[16px] font-medium tracking-[0.1em] text-muted uppercase">
              {ASCEND_STAGE_GRADES[stage]} · {ASCEND_STAGE_LABEL[stage]}
            </h3>
            <Steps
              steps={mine.map((s) => ({ key: s.key, label: s.title, n: byStep[s.key] ?? 0 }))}
              of={of}
              unit={UNIT}
              label={`${ASCEND_STAGE_LABEL[stage]}: estudiantes con algo registrado en cada paso`}
            />
          </div>
        );
      })}
    </div>
  );
}

export function AscendRouteCounts({
  explored,
  decided,
  undecided,
  total,
  className,
}: {
  explored: Record<AscendRoute, number>;
  decided: Record<AscendRoute, number>;
  undecided: number;
  total: number;
  className?: string;
}) {
  const n = (v: number) => (v === 1 ? "1 estudiante" : `${v} estudiantes`);
  return (
    <div className={cn("flex flex-col gap-6", className)}>
      <ul className="m-0 grid list-none grid-cols-1 gap-6 p-0 tablet:grid-cols-3 tablet:gap-8">
        {ASCEND_ROUTES.map((r) => (
          <li key={r} className="flex min-w-0 flex-col gap-3 border-t border-line pt-3">
            <h3 className="m-0 font-voice text-24 leading-[1.2] font-semibold">
              {ASCEND_ROUTE_LABEL[r]}
            </h3>
            {[
              { v: explored[r], words: "con algo registrado sobre esta ruta" },
              { v: decided[r], words: "anotaron una decisión sobre esta ruta" },
            ].map((row) => (
              <p key={row.words} className="m-0 flex items-baseline gap-3">
                <span
                  aria-hidden="true"
                  className="min-w-[2ch] font-voice text-30 leading-none font-semibold [font-variant-numeric:lining-nums_tabular-nums]"
                >
                  {row.v}
                </span>
                <span className="text-14">
                  <span className="sr-only">{n(row.v)} </span>
                  {row.words}
                </span>
              </p>
            ))}
          </li>
        ))}
      </ul>
      <p className="m-0 max-w-[60ch] border-t border-line pt-3">
        <span className="font-semibold">
          {numberWord(undecided, true)} de {numberWord(total)}
        </span>{" "}
        todavía sin una decisión. Es lo normal mientras exploran: la ruta empieza explorando, no
        eligiendo. Un estudiante puede anotar más de una ruta (un plan y sus alternativas).
      </p>
    </div>
  );
}
