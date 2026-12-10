import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { BackArrow, Eyebrow, FamilyScreen, NightBlock, Record } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { PDP_LABEL, PDP_QUESTIONS, STAGE_ATTR } from "@/lib/domain/enums";
import { loadThread, parsePdpFilter } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import { formatSection, formatThreadLabel, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "El hilo del año" };

/**
 * V03 · The year thread (E8-01, E8-02). Every delivered window of the year, newest first,
 * filterable by the four questions of the Programa de Desarrollo Personal Paradise. "Lo
 * que se repite" appears only when the tutor approved a pattern. Filters are links, so
 * the page works without JavaScript and the filter is in the URL.
 */
export default async function ThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ pregunta?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const filter = parsePdpFilter((await searchParams).pregunta);
  const now = (await requestClock()).now();
  const thread = await loadThread(actor, id.data, filter, now);
  if (!thread) notFound();
  const { student, items, total, pattern } = thread;
  const latest = thread.latest;
  const base = `/hilo/${student.id}`;

  const count = filter
    ? items.length === 0
      ? `Ninguna de ${numberWord(total)} · ${PDP_LABEL[filter]}`
      : `${numberWord(items.length, true)} de ${numberWord(total)} · ${PDP_LABEL[filter]}`
    : total === 1
      ? "La primera de este año"
      : `Las ${numberWord(total)} de este año`;

  return (
    <FamilyScreen stage={STAGE_ATTR[student.stage]}>
      <header className="flex h-[56px] items-center justify-between gap-4 px-6">
        <Link
          href={latest ? `/ventana/${latest.id}` : "/"}
          prefetch={false}
          data-print="hide"
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline transition-state hover:text-stage-deep active:text-stage-deep"
        >
          <BackArrow />
          {latest ? "Esta semana" : "Inicio"}
        </Link>
        <div className="font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase">
          {student.schoolYear} · {formatSection(student.sectionName)}
        </div>
      </header>
      <main className="flex flex-1 flex-col">
        <div className="flex flex-col gap-3 px-6 pt-6">
          <Eyebrow>
            {total === 0
              ? "Todavía ninguna"
              : total === 1
                ? "Un viernes"
                : `${numberWord(total, true)} viernes`}
          </Eyebrow>
          <h1 className="m-0 font-voice text-60 leading-[0.95] font-semibold tracking-[-0.03em] break-words">
            El hilo de {student.firstName}
          </h1>
          <p className="m-0 text-muted">
            Cada ventana es un punto. Juntas muestran en quién se está convirtiendo.
          </p>
        </div>

        {total === 0 ? (
          <section className="flex flex-col gap-3 px-6 pt-12">
            <p className="m-0 font-voice text-30 leading-[1.15] font-semibold">
              Todavía no hay ventanas de {student.firstName} este año.
            </p>
            <p className="m-0 text-muted">
              {thread.nextArrival
                ? `La primera llega ${formatArrival(thread.nextArrival, now)} Cada viernes se suma un punto a este hilo.`
                : "Cada viernes se suma un punto a este hilo."}
            </p>
          </section>
        ) : (
          <>
            <nav aria-label="Filtrar por pregunta" className="flex flex-wrap gap-2 px-6 pt-6">
              <FilterChip href={base} selected={!filter}>
                Todas
              </FilterChip>
              {PDP_QUESTIONS.map((q) => (
                <FilterChip key={q} href={`${base}?pregunta=${q}`} selected={filter === q}>
                  {PDP_LABEL[q]}
                </FilterChip>
              ))}
            </nav>
            <div className="px-6 pt-4" role="status" aria-live="polite">
              <Record>{count}</Record>
            </div>
            {items.length === 0 ? (
              <p className="m-0 px-6 pt-4 text-muted">
                Todavía ninguna ventana de {student.firstName} habla de{" "}
                {filter ? PDP_LABEL[filter] : ""}. Las demás siguen en «Todas».
              </p>
            ) : (
              <ol className="m-0 flex list-none flex-col px-6 pt-2">
                {items.map((it) => (
                  <li key={it.id}>
                    <Link
                      href={`/ventana/${it.id}`}
                      prefetch={false}
                      className="flex flex-col gap-2 border-t border-line py-4 text-night no-underline transition-state hover:text-stage-deep active:text-stage-deep"
                    >
                      <span className="flex justify-between gap-3 font-mono text-11 tracking-[0.06em] text-muted uppercase">
                        <span>{formatThreadLabel(it.week)}</span>
                        <span>
                          {it.variant === "dificil"
                            ? "Semana difícil"
                            : it.pdp
                              ? PDP_LABEL[it.pdp]
                              : ""}
                        </span>
                      </span>
                      <span className="font-voice text-24 leading-[1.15] font-semibold">
                        {it.moment}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}

        {pattern ? (
          <NightBlock
            eyebrow="Lo que se repite"
            question={pattern.statement}
            quoted={false}
            voice="asserted"
            guidance={pattern.detail}
          />
        ) : null}

        <footer className="mt-auto px-6 pt-6 pb-8">
          <Record>Al cierre del año, el hilo se convierte en «Mi año en Paradise»</Record>
        </footer>
      </main>
    </FamilyScreen>
  );
}

function FilterChip({
  href,
  selected,
  children,
}: {
  href: string;
  selected: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "inline-flex min-h-[44px] items-center rounded-sm border border-night px-4 text-14 font-medium no-underline transition-state active:scale-[.98]",
        selected
          ? "bg-night text-on-night active:bg-night-soft"
          : "bg-transparent text-night hover:bg-paper active:bg-paper",
      )}
    >
      {children}
    </Link>
  );
}
