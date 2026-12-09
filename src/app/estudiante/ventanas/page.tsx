import { EmptyState, Eyebrow, SignatureRow } from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";
import { formatThreadLabel } from "@/lib/format";
import { pastWindows } from "@/lib/student/submissions";

export const metadata = { title: "Mis ventanas" };

/**
 * E9-01: the student's own delivered windows, newest first. RLS returns only their own
 * and only once delivered; no one else's window can appear here.
 */
export default async function PastWindowsPage() {
  const actor = await requireStudent();
  const windows = await pastWindows(actor);
  return (
    <main className="flex flex-1 flex-col pb-12">
      <div className="flex flex-col gap-2 px-6 pt-8">
        <Eyebrow as="h1">Mis ventanas</Eyebrow>
        <p className="m-0 text-muted">Las que ya llegaron a su familia, de la más reciente.</p>
      </div>
      {windows.length === 0 ? (
        <EmptyState title="Todavía no hay ventanas entregadas.">
          Cuando su primera ventana llegue a su familia, la encontrará aquí.
        </EmptyState>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-12 p-0 px-6 pt-8">
          {windows.map((w) => (
            <li key={w.id}>
              <article className="flex flex-col gap-4" aria-labelledby={`w-${w.id}`}>
                <Eyebrow as="h2">
                  <span id={`w-${w.id}`}>{formatThreadLabel(w)}</span>
                </Eyebrow>
                {w.moment ? (
                  <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
                    {w.moment}
                  </p>
                ) : null}
                {w.tutor_line ? (
                  <p className="m-0 text-16">
                    <span className="sr-only">Línea de su tutoría: </span>
                    {w.tutor_line}
                  </p>
                ) : null}
                {w.question ? (
                  <p className="m-0 font-voice text-20 font-semibold">
                    <span className="sr-only">Pregunta: </span>
                    {w.question}
                  </p>
                ) : null}
                <SignatureRow
                  who={w.drafted_by === "student" ? "Escrita por usted" : (w.author ?? "Tutoría")}
                  when={formatThreadLabel(w)}
                />
              </article>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
