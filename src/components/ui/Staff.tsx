import type { ReactNode } from "react";

import { Record } from "./Eyebrow";
import { cn } from "./cn";

/**
 * 12 px check: filled jade passes, 2 px red-deep outline fails, empty is not applicable.
 * The jade fill alone is 1.9:1 on ground (WCAG 1.4.11 asks 3:1), so it carries a 1 px
 * jade-deep edge (8.5:1).
 */
export function CheckSquare({ state, label }: { state: "pass" | "fail" | "na"; label: string }) {
  const word = state === "pass" ? "cumple" : state === "fail" ? "no cumple" : "no aplica";
  return (
    <span className="inline-flex items-center gap-2 text-14">
      <span
        aria-hidden="true"
        className={cn(
          "block size-3 shrink-0 rounded-mark",
          state === "pass" && "border border-ey-deep bg-ey",
          state === "fail" && "border-2 border-gp-deep",
          state === "na" && "border border-line",
        )}
      />
      <span>
        {label}
        <span className="sr-only">: {word}</span>
      </span>
    </span>
  );
}

const STATUS = {
  lista: { text: "Listo", className: "text-ey-deep" },
  por_revisar: { text: "Por revisar", className: "text-gp-deep" },
  la_escribe_usted: { text: "Lo escribe usted", className: "text-night" },
} as const;

/** Review status in mono. */
export function StatusLabel({ status }: { status: keyof typeof STATUS }) {
  const s = STATUS[status];
  return (
    <span className={cn("font-mono text-11 font-medium tracking-[0.06em] uppercase", s.className)}>
      {s.text}
    </span>
  );
}

/** Needs-attention block: the problem in bold, one sentence of help, one action. */
export function FlagBlock({
  title,
  children,
  action,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div role="note" className="flex flex-col gap-2 rounded-block bg-alert-bg p-4 text-alert-ink">
      <div className="font-semibold">{title}</div>
      {children ? <div className="text-14">{children}</div> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

/** Serif 60 px figure with a mono label under it. */
export function BigFigure({ value, label }: { value: ReactNode; label: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="font-voice text-60 leading-none font-semibold tracking-[-0.02em] [font-variant-numeric:lining-nums]">
        {value}
      </div>
      <Record>{label}</Record>
    </div>
  );
}

/** Desktop list row: top divider, 16 px vertical padding; hover and selected use paper. */
export function ListRow({
  children,
  selected = false,
  columns = "1fr auto",
  className,
}: {
  children: ReactNode;
  selected?: boolean;
  /** CSS grid-template-columns. */
  columns?: string;
  className?: string;
}) {
  return (
    <div
      aria-current={selected ? "true" : undefined}
      className={cn(
        "grid items-center gap-4 border-t border-line px-4 py-4 transition-colors hover:bg-paper",
        selected && "bg-paper",
        className,
      )}
      style={{ gridTemplateColumns: columns }}
    >
      {children}
    </div>
  );
}
