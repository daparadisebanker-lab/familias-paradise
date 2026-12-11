import type { ConversationWeek } from "@/lib/family/figures";

import { cn } from "../../ui/cn";
import { CasaMark, Knot, PresenceMark } from "../marks";

/**
 * «La conversación» (VISUAL_VISION §6): one column per delivered window, in week order. The
 * week number in mono, the knot (the school spoke), under it whether the family opened it
 * and, last, the casa mark when this guardian replied. Columns wrap, each one complete, so
 * a whole year holds at 320 px. Decorative: the Figure around it carries the words and a
 * hidden table with the same facts. Server component.
 */
export function Conversation({
  weeks,
  className,
}: {
  weeks: readonly ConversationWeek[];
  className?: string;
}) {
  return (
    <ol
      aria-hidden="true"
      className={cn(
        "m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(20px,1fr))] gap-x-1 gap-y-4 p-0",
        className,
      )}
    >
      {weeks.map((w) => (
        <li key={w.id} className="flex flex-col items-center gap-2">
          <span className="font-mono text-11 leading-4 tracking-[0.06em] text-muted tabular-nums">
            {w.week}
          </span>
          <span className="flex h-3 items-center">
            <Knot variant={w.hard ? "dificil" : "ventana"} />
          </span>
          {/* A hairline joins the window to what home did with it. */}
          <span className="block h-2 w-px bg-line" />
          <span className="flex h-3 items-center">
            <PresenceMark present={w.opened} size={8} />
          </span>
          <span className="flex h-3 items-center">{w.replied ? <CasaMark /> : null}</span>
        </li>
      ))}
    </ol>
  );
}
