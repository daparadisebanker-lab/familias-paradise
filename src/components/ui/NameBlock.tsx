import { Eyebrow } from "./Eyebrow";
import { cn } from "./cn";

/**
 * The stage tag, the same everywhere: an 8 px square (no radius) in the stage accent, then
 * "4.º B · Global Primary" as a record (mono, uppercase, .06em).
 */
export function StageTag({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 font-mono text-12 tracking-[0.06em] text-muted uppercase",
        className,
      )}
    >
      {/* The school's stage mark: a square with its lower-right quarter stepped
          (public/brand/etapas/marca-*.svg), drawn inline in the stage accent. 10 px: at
          8 px the step is under 2 px and disappears. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        className="block size-[10px] shrink-0 fill-stage"
        focusable="false"
      >
        <path d="M0 0H100V74.7H50V100H0Z" />
      </svg>
      {children}
    </div>
  );
}

/**
 * Eyebrow, the child's first name at 76 px, the stage tag. `rise` staggers the three lines
 * as the shutters clear (delays 850, 910, 970 ms; none with reduced motion). 8 px from the
 * eyebrow to the name, 12 px from the name to the stage tag.
 */
export function NameBlock({
  name,
  stageLabel,
  eyebrow = "Ventana de la semana",
  rise = false,
  as: Heading = "h1",
}: {
  name: string;
  stageLabel: string;
  eyebrow?: string;
  rise?: boolean;
  /** h1 on the family's page; a lower level where the window is shown inside another page. */
  as?: "h1" | "h2" | "h3" | "h4";
}) {
  // Delays live in CSS (globals.css) so reduced motion can cancel them.
  return (
    <div className="flex flex-col gap-2 px-6 pt-8">
      <div className={rise ? "rise rise-1" : undefined}>
        <Eyebrow>{eyebrow}</Eyebrow>
      </div>
      <Heading
        className={cn(
          rise && "rise rise-2",
          "m-0 font-voice text-76 leading-[0.95] font-semibold tracking-[-0.03em] break-words",
        )}
      >
        {name}
      </Heading>
      <div className={cn(rise && "rise rise-3", "pt-1")}>
        <StageTag>{stageLabel}</StageTag>
      </div>
    </div>
  );
}
