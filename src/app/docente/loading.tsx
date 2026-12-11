import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { Eyebrow, cn } from "@/components/ui";

/**
 * Inside the staff shell, the shape every docente screen now has: the host header, then the
 * section's frame (band, header field, the work in panels). Neutral: the stage is not known
 * until the page loads, so the skeleton never guesses a world. It starts at the pages' own
 * left edge, so nothing jumps when the screen replaces it.
 */
export default function Loading() {
  return (
    <section
      role="status"
      aria-live="polite"
      data-docente-loading
      className={cn("fp-delayed flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}
    >
      <div className="flex flex-col gap-4">
        <Eyebrow>Cargando</Eyebrow>
        <div aria-hidden="true" className="h-[38px] w-3/4 max-w-[560px] bg-paper" />
        <div aria-hidden="true" className="h-4 w-1/2 max-w-[420px] bg-paper" />
      </div>
      <div aria-hidden="true" className="flex flex-col">
        <div className="h-2 bg-line" />
        <div className="h-[88px] bg-paper" />
        <div className="grid grid-cols-1 gap-2 pt-8 md:grid-cols-2 lg:grid-cols-3">
          <div className="h-[176px] bg-paper md:col-span-2" />
          <div className="h-[176px] bg-paper" />
          <div className="h-[136px] bg-paper" />
          <div className="h-[136px] bg-paper" />
          <div className="h-[136px] bg-paper" />
        </div>
      </div>
      <span className="sr-only">Un momento, por favor.</span>
    </section>
  );
}
