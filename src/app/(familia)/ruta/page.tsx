import Link from "next/link";
import { notFound } from "next/navigation";

import { Agenda } from "@/components/calendar/Agenda";
import { SpaceFrame, SpaceSection } from "@/components/espacios";
import { Record } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { loadEvents } from "@/lib/academics/events";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { loadSpaceChildren } from "@/lib/family/spaces";
import { MONTHS_LONG } from "@/lib/family/spaces/child";
import { loadRuta } from "@/lib/family/spaces/ruta";
import { formatSection, formatShortDate, limaDateKey } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Ruta de familias" };

/** Said on every practice until the school confirms the year's Ruta (docs/PENDING_SOURCES.md). */
const EXAMPLE = "Prácticas de ejemplo, pendientes de confirmar con el colegio";

/**
 * Ruta de familias (owner's brief §3): what the family can do this term, from real rows
 * only. The month's home practice (the one the latest Momento carries), the question that
 * Momento leaves for home and whether the family answered it, the year's practices month by
 * month, and the next dates that reach the child's section. The school's full programme for
 * families is not in the repository: nothing here invents one (docs/PENDING_SOURCES.md).
 */
export default async function RutaRoute({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const now = (await requestClock()).now();
  const hijo = (await searchParams).hijo;
  const [view, siblings] = await Promise.all([loadRuta(actor, now), loadSpaceChildren(actor)]);
  if (!view) notFound();
  const rc = view.children.find((c) => c.child.id === hijo) ?? view.children[0];
  if (!rc) notFound();
  const { child, latest } = rc;
  const name = child.firstName;
  const events = await loadEvents(actor, {
    from: limaDateKey(now),
    sectionId: child.sectionId,
    limit: 12,
  });
  const linked =
    latest?.practiceMonth != null
      ? (view.practices.find((p) => p.month === latest.practiceMonth) ?? null)
      : null;
  const practice = linked ?? view.practices.find((p) => p.month === view.month) ?? null;
  const practiceMonth = practice ? MONTHS_LONG[practice.month - 1]! : null;

  return (
    <SpaceFrame
      space="ruta"
      child={child}
      siblings={siblings}
      hrefFor={(sid) => `/ruta?hijo=${sid}`}
      eyebrow={`Ruta de familias · ${formatSection(child.sectionName)}`}
      title="Lo que ustedes pueden hacer este mes"
      lede={
        <p className="m-0">
          Una práctica de casa por mes, la pregunta del Momento de {name} y las fechas en que la
          familia participa.
        </p>
      }
      records={[EXAMPLE, "Datos de ejemplo: estudiantes y registros ficticios"]}
      bar={`${view.schoolYear ?? child.schoolYear} · ${formatSection(child.sectionName)}`}
      live={["ventana_entregada", "respuesta", "evento"]}
      offsetMs={clockOffsetMs(now)}
    >
      {practice ? (
        <section
          aria-labelledby="practica"
          data-ruta-practice={practice.month}
          className="-mx-6 flex flex-col gap-4 bg-night px-6 py-12 text-on-night tablet:mx-0 tablet:rounded-panel tablet:px-8 lg:px-12 lg:py-16"
        >
          <div className="flex items-center gap-2 font-mono text-11 leading-[1.5] font-medium tracking-[0.1em] text-on-night-muted uppercase">
            <span aria-hidden="true" className="block h-px w-[20px] shrink-0 bg-current" />
            Práctica de {practiceMonth}
          </div>
          <h2
            id="practica"
            className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48 lg:leading-none"
          >
            {practice.title}
          </h2>
          <p className="m-0 max-w-[48ch] font-voice text-24 leading-[1.25] lg:text-30 lg:leading-[1.2]">
            {practice.practice}
          </p>
          <Record tone="on-night">
            {linked && latest
              ? `Ruta de familias · la trae el Momento del ${formatShortDate(latest.day)}`
              : `Ruta de familias · ${view.schoolYear ?? ""}`}{" "}
            · {EXAMPLE}
          </Record>
        </section>
      ) : (
        <SpaceSection id="practica" title="Todavía sin práctica este mes">
          <p className="m-0 text-muted">
            Cuando el colegio registre la práctica de este mes, aparecerá aquí.
          </p>
        </SpaceSection>
      )}

      <SpaceSection
        id="momento"
        title="Con el Momento de esta semana"
        lede={<p className="m-0">La pregunta que el Momento deja para la casa.</p>}
      >
        {latest ? (
          <>
            {latest.task ? (
              <p className="m-0 font-voice text-30 leading-[1.15] font-medium">{latest.question}</p>
            ) : (
              <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium italic">
                «{latest.question}»
              </p>
            )}
            <Record>
              Momento de {name} · {formatShortDate(latest.day)}
            </Record>
            <p className="m-0 font-medium" data-ruta-replied={latest.replied || undefined}>
              {latest.replied
                ? "Ustedes ya respondieron este Momento."
                : "Todavía no responden este Momento."}
            </p>
            <div className="flex flex-col gap-1 tablet:flex-row tablet:items-center tablet:gap-6">
              {latest.replied ? null : (
                <Link
                  href={`/ventana/${latest.id}/responder`}
                  prefetch={false}
                  className="inline-flex min-h-[56px] items-center justify-center rounded-pill bg-night px-8 text-16 font-semibold text-on-night no-underline transition-state hover:bg-night-soft active:scale-[0.98]"
                >
                  Responder el Momento
                </Link>
              )}
              <Link
                href={`/ventana/${latest.id}`}
                prefetch={false}
                className="inline-flex min-h-[44px] items-center self-start font-medium underline underline-offset-4 transition-state hover:text-stage-deep tablet:self-auto"
              >
                Ver el Momento de {name}
              </Link>
            </div>
          </>
        ) : (
          <p className="m-0 text-muted">Todavía no llega el primer Momento de {name}.</p>
        )}
      </SpaceSection>

      <SpaceSection
        id="fechas"
        title="Fechas para la familia"
        lede={<p className="m-0">Las que llegan a la sección de {name}, con quién las registró.</p>}
      >
        <Agenda
          events={events.filter((e) => e.kind !== "momento")}
          audience="familia"
          now={now}
          limit={4}
          heading="Lo que viene"
          headingLevel={3}
          empty={<p className="m-0 text-muted">No hay fechas registradas todavía.</p>}
        />
      </SpaceSection>

      <SpaceSection
        id="anio"
        title="El año, mes a mes"
        lede={<p className="m-0">Una práctica por mes, de marzo a diciembre.</p>}
      >
        {view.practices.length ? (
          <ol className="m-0 flex list-none flex-col p-0" data-ruta-months>
            {view.practices.map((p) => {
              const state =
                p.month < view.month ? "hecho" : p.month === view.month ? "ahora" : "por_venir";
              return (
                <li
                  key={p.month}
                  aria-current={state === "ahora" ? "true" : undefined}
                  className={cn(
                    "grid grid-cols-[96px_minmax(0,1fr)] gap-4 border-t border-line py-3",
                    state === "ahora" && "border-night",
                  )}
                >
                  <Record className={cn(state === "ahora" && "font-medium text-night")}>
                    {MONTHS_LONG[p.month - 1]}
                    {state === "ahora" ? " · ahora" : ""}
                  </Record>
                  <span className={cn(state === "por_venir" ? "text-muted" : "font-medium")}>
                    {p.title}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="m-0 text-muted">El colegio todavía no registra las prácticas del año.</p>
        )}
        <Record>{EXAMPLE}</Record>
      </SpaceSection>
    </SpaceFrame>
  );
}
