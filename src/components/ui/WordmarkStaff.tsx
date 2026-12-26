import { WordmarkArt, type WordmarkProps } from "./Wordmark";
import { WORDMARK_STAFF } from "./wordmark-staff";

/** «Staff Paradise», stacked: the team's portal (DESIGN_GUIDE §2, Wordmark). Minimum 22 px high. */
export function WordmarkStaff({ height = 28, ...props }: WordmarkProps) {
  return (
    <WordmarkArt
      art={WORDMARK_STAFF}
      form="staff"
      label="Staff Paradise"
      height={height}
      {...props}
    />
  );
}

/**
 * The staff bar's left: the wordmark, a hairline, then the person's team as its subtitle
 * («Docentes», «Coordinación», «Bienestar», «Dirección», «Administración»), on the baseline
 * of «Paradise», as the official lockup sets words beside the imagotype.
 */
export function StaffMark({ team, decorative }: { team?: string; decorative?: boolean }) {
  return (
    <span className="flex items-end gap-3">
      <WordmarkStaff decorative={decorative} />
      {team ? (
        <>
          <span aria-hidden="true" className="h-[28px] w-px bg-current opacity-30" />
          <span data-staff-team className="text-16 leading-none font-medium tracking-[-0.01em]">
            {team}
          </span>
        </>
      ) : null}
    </span>
  );
}
