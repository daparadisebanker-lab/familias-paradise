import Link from "next/link";
import { notFound } from "next/navigation";

import { WindowRecord } from "@/components/student/WindowRecord";
import { BackArrow, Eyebrow, Record } from "@/components/ui";
import { Figure, YearThread } from "@/components/viz";
import { requireStudent } from "@/lib/auth/guards";
import { requestClock } from "@/lib/request-clock";
import { loadStudentThread, studentKnots, studentWindowHref } from "@/lib/student/figures";

export const metadata = { title: "Mi ventana" };

/**
 * One of the student's delivered windows, opened from a knot of «Mi hilo». RLS returns
 * only their own windows once delivered, so a week without one (or someone else's) is a
 * 404. On wide screens the window is read on the left; «Lo que hay detrás», where the week
 * sits in the year and the neighbouring weeks are on the right.
 */
export default async function MyWindowPage({ params }: { params: Promise<{ semana: string }> }) {
  const { semana } = await params;
  const n = Number(semana);
  if (!Number.isInteger(n) || n < 1 || n > 60) notFound();
  const actor = await requireStudent();
  const thread = await loadStudentThread(actor, (await requestClock()).now());
  const i = thread.windows.findIndex((w) => w.week === n);
  if (i < 0) notFound();
  const w = thread.windows[i]!;
  const prev = thread.windows[i - 1];
  const next = thread.windows[i + 1];
  const neighbour =
    "transition-state flex min-h-[56px] min-w-0 flex-1 flex-col justify-center gap-1 border-t border-line pt-3 no-underline hover:text-stage-deep";

  return (
    <main className="flex flex-1 flex-col gap-8 pt-6 pb-16 lg:pt-8">
      <Link
        href="/estudiante/ventanas"
        className="flex min-h-[44px] items-center gap-2 self-start text-[15px] font-medium no-underline hover:text-stage-deep"
      >
        <BackArrow />
        Volver a mi hilo
      </Link>
      <div className="grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <WindowRecord w={w} heading="h1" size="page" />
        <aside aria-label="Sobre esta ventana" className="flex min-w-0 flex-col gap-12">
          {w.behind.length > 0 ? (
            <section aria-labelledby="detras" className="flex flex-col gap-3">
              <Eyebrow as="h2" className="m-0">
                <span id="detras">Lo que hay detrás</span>
              </Eyebrow>
              <dl className="m-0 flex flex-col gap-3">
                {w.behind.map((b, k) => (
                  <div key={k} className="flex flex-col gap-1 border-t border-line pt-3">
                    <dt>
                      <Record>{b.label}</Record>
                    </dt>
                    <dd className="m-0">{b.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          <Figure
            eyebrow="En su año"
            headingLevel={2}
            caption="Cada nudo es una ventana que llegó a su familia. No es una calificación."
          >
            <YearThread
              size="mini"
              weeks={thread.weeks}
              knots={studentKnots(thread.windows)}
              today={thread.today}
              href="/estudiante/ventanas"
              label="Ver mi hilo completo"
              casa={false}
            />
          </Figure>
          {prev || next ? (
            <nav aria-label="Otras semanas" className="flex gap-6">
              {prev ? (
                <Link href={studentWindowHref(prev.week)} className={neighbour}>
                  <Record>Anterior</Record>
                  <span className="text-[15px] font-medium underline underline-offset-4">
                    {prev.weekLabel}
                  </span>
                </Link>
              ) : (
                <span className="flex-1" />
              )}
              {next ? (
                <Link href={studentWindowHref(next.week)} className={`${neighbour} text-right`}>
                  <Record>Siguiente</Record>
                  <span className="text-[15px] font-medium underline underline-offset-4">
                    {next.weekLabel}
                  </span>
                </Link>
              ) : (
                <span className="flex-1" />
              )}
            </nav>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
