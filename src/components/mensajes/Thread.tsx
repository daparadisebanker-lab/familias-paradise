import { Record, cn } from "@/components/ui";
import type { Message, Person } from "@/lib/conversations/model";
import { formatDateTime } from "@/lib/format";

/**
 * What the family and the school said to each other, oldest first. The reader's own side
 * stands on the right on night; the other side on the left on paper. Every message names
 * who wrote it and when: the side and the surface never carry it alone.
 */
export function Thread({
  messages,
  side,
  people,
}: {
  messages: readonly Message[];
  side: "familia" | "colegio";
  people: readonly Person[];
}) {
  const said = messages.filter((m) => !m.internal);
  if (said.length === 0)
    return (
      <p className="m-0 text-muted">Los mensajes anteriores no están disponibles para usted.</p>
    );
  return (
    <ol className="m-0 flex list-none flex-col gap-4 p-0" data-thread>
      {said.map((m) => {
        const mine = m.fromFamily === (side === "familia");
        const tutor = people.find((p) => p.id === m.authorId)?.tutor;
        return (
          <li
            key={m.id}
            data-message={m.fromFamily ? "familia" : "colegio"}
            className={cn("flex max-w-[56ch] flex-col gap-1", mine ? "self-end" : "self-start")}
          >
            <Record className={mine ? "self-end" : undefined}>
              {side === "familia" && mine ? "Usted" : m.author}
              {tutor && !m.fromFamily ? " · Tutoría" : ""} · {formatDateTime(m.at)}
            </Record>
            <p
              className={cn(
                "m-0 rounded-block p-4 break-words whitespace-pre-line",
                mine ? "bg-night text-on-night" : "bg-paper text-night",
              )}
            >
              {m.body}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
