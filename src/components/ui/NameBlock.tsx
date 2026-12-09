import { Eyebrow } from "./Eyebrow";
import { cn } from "./cn";

/** 8 px square in the stage accent + "4.º B · Global Primary" in mono. */
export function StageTag({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2 font-mono text-12 text-muted", className)}>
      <span aria-hidden="true" className="block size-2 shrink-0 bg-stage" />
      {children}
    </div>
  );
}

/**
 * Eyebrow, the child's first name at 76 px, the stage tag. `rise` staggers the three lines
 * after the window opens (delays 1s, 1.08s, 1.16s; none with reduced motion).
 */
export function NameBlock({
  name,
  stageLabel,
  eyebrow = "Ventana de la semana",
  rise = false,
}: {
  name: string;
  stageLabel: string;
  eyebrow?: string;
  rise?: boolean;
}) {
  // Delays live in CSS (globals.css) so reduced motion can cancel them.
  const r = (step: 1 | 2 | 3) => (rise ? { className: `rise rise-${step}` } : {});
  return (
    <div className="flex flex-col gap-2 px-6 pt-8">
      <div {...r(1)}>
        <Eyebrow>{eyebrow}</Eyebrow>
      </div>
      <h1
        className={cn(
          rise && "rise rise-2",
          "m-0 font-voice text-76 leading-[0.95] font-semibold tracking-[-0.03em] break-words",
        )}
      >
        {name}
      </h1>
      <div {...r(3)}>
        <StageTag>{stageLabel}</StageTag>
      </div>
    </div>
  );
}
