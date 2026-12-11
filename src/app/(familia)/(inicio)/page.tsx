import { redirect } from "next/navigation";
import { z } from "zod";

import { ActivityStrip, NextMomento } from "@/components/calendar";
import { DoorPage, StageDoors } from "@/components/stage";
import { Eyebrow, Page, PageFooter, Record, TextLink, TopBar } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { gradeOfSection } from "@/lib/calendar";
import { activitiesFor } from "@/lib/calendar/activities";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { buildDoors, loadDoorFacts } from "@/lib/family/doors";
import { loadFamilyYears } from "@/lib/family/figures";
import { loadHome, type HomeChild } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import { formatShortDate, formatWeekLabel, limaParts, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { StateScreen } from "../_components/StateScreen";

export const metadata = { title: "Inicio" };

/**
 * F01 Inicio, phone first (DESIGN_GUIDE §13). The host: cream and night, calm, the same for
 * every family. The event is the doors, one per child: each opens that child's stage world
 * (/espacios/[id]), says one live line from a real record with its date and source, this
 * week's Momento (and a second, smaller target that opens it) and the stage's own lead figure.
 * Above them only the greeting; below them, quietly, the dinner questions of the week, when
 * the next Momento arrives (the date block), the family calendar and the school's activities
 * of the year for each child's stage (no dates). With one child the door is one wide panel.
 * Nothing on this page is styled by a world except inside each door's own scope.
 */
export default async function FamilyHome({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const now = (await requestClock()).now();
  const home = await loadHome(actor, now);
  if (!home) return null;
  const { children } = home;
  // An old link to one child's spaces (`/?hijo=<id>#espacios`) now opens that child's world.
  const hijo = z.uuid().safeParse((await searchParams).hijo);
  if (hijo.success && children.some((c) => c.student.id === hijo.data))
    redirect(`/espacios/${hijo.data}`);
  const ids = children.map((c) => c.student.id);
  const [years, facts] = await Promise.all([
    loadFamilyYears(actor, ids, now),
    loadDoorFacts(actor, children, now),
  ]);
  const doors = buildDoors(children, facts, years, now);

  const thisWeek = children.filter((c) => c.thisWeek.kind === "entregada" && c.window);
  // The school's activities of the year (no dates), once per stage the children are in.
  const activityGroups = [...new Set(children.map((c) => c.student.stage))].map((stage) => ({
    stage,
    names: children.filter((c) => c.student.stage === stage).map((c) => c.student.firstName),
    activities: activitiesFor(
      stage,
      children
        .filter((c) => c.student.stage === stage)
        .flatMap((c) => gradeOfSection(c.student.sectionName) ?? []),
    ),
  }));

  return (
    <DoorPage>
      <Page width={children.length === 0 ? "column" : "page"}>
        <div className="-mx-6 tablet:mx-0">
          <TopBar
            right={home.week ? formatWeekLabel(home.week) : formatShortDate(now)}
            className="tablet:px-0"
          />
        </div>
        {children.length === 0 ? (
          <main className="-mx-6 flex flex-1 flex-col">
            {home.pendingLinks > 0 ? (
              <StateScreen eyebrow="Inicio" title="Estamos confirmando sus datos." role="status">
                El colegio está verificando que usted es apoderado o apoderada. Cuando termine, aquí
                verá el Momento de cada semana. No necesita hacer nada más.
              </StateScreen>
            ) : (
              <StateScreen eyebrow="Inicio" title="Todavía no hay estudiantes en su cuenta.">
                Si cree que es un error, escríbanos por WhatsApp al 905 474 148.
              </StateScreen>
            )}
          </main>
        ) : (
          <main className="flex flex-1 flex-col" data-family-home>
            <div className="flex flex-col gap-3 pt-6 lg:pt-12">
              <Eyebrow>{formatShortDate(now)}</Eyebrow>
              <h1 className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48 lg:leading-none">
                {greeting(now)}
                {home.guardianName ? `, ${home.guardianName}` : ""}.
              </h1>
              <p className="m-0 max-w-[56ch] text-muted">{summary(children)}</p>
            </div>

            <section aria-label={doorsLabel(children)} className="pt-8 lg:pt-12" data-doors>
              <StageDoors doors={doors} />
            </section>

            {home.pendingLinks > 0 ? (
              <p className="m-0 pt-8 text-14 text-muted">
                {home.pendingLinks === 1
                  ? "Hay un estudiante más que el colegio todavía está verificando. Aparecerá aquí cuando termine."
                  : "Hay estudiantes que el colegio todavía está verificando. Aparecerán aquí cuando termine."}
              </p>
            ) : null}

            {thisWeek.length > 0 ? (
              <section
                data-print="night"
                className="-mx-6 mt-12 flex flex-col gap-3 bg-night px-6 py-12 text-on-night tablet:mx-0 tablet:rounded-panel tablet:px-8 lg:mt-16 lg:px-12"
              >
                <Eyebrow as="h2" tone="on-night">
                  {thisWeek.length === 1 ? "Para la cena" : "Para la cena, una por cada uno"}
                </Eyebrow>
                <div
                  className={cn(
                    "flex flex-col gap-6",
                    thisWeek.length === 2 && "lg:grid lg:grid-cols-2 lg:gap-12",
                    thisWeek.length > 2 && "lg:grid lg:grid-cols-3 lg:gap-12",
                  )}
                >
                  {thisWeek.map((c) => {
                    // A question is said (italic, «»); an Early Years home task is asserted.
                    const task = c.window!.variant === "early_years";
                    return (
                      <div key={c.student.id} className="flex flex-col gap-2">
                        {thisWeek.length > 1 ? (
                          <Record tone="on-night">{c.student.firstName}</Record>
                        ) : null}
                        <p
                          className={
                            task
                              ? "m-0 font-voice text-30 leading-[1.15] font-medium tracking-[-0.01em]"
                              : "hang-quote m-0 font-voice text-30 leading-[1.15] font-medium tracking-[-0.01em] italic"
                          }
                        >
                          {task ? c.window!.question : `«${c.window!.question}»`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            <div
              className={cn(
                "flex flex-col gap-2 tablet:flex-row tablet:items-end tablet:justify-between tablet:gap-8",
                thisWeek.length === 0 ? "mt-12 border-t border-line pt-8 lg:mt-16" : "pt-12",
              )}
            >
              {home.nextArrival ? <NextMomento at={home.nextArrival} now={now} /> : null}
              <TextLink
                href="/calendario"
                prefetch={false}
                className="inline-flex min-h-[44px] items-center self-start tablet:self-end"
                data-calendar-link
              >
                Ver el calendario de la familia
              </TextLink>
            </div>

            <ActivityStrip groups={activityGroups} className="pt-16 lg:pt-24" />
          </main>
        )}
        <div className="-mx-6">
          <PageFooter
            record={
              home.nextArrival
                ? children.length > 0
                  ? undefined
                  : `El próximo Momento llega ${formatArrival(home.nextArrival, now)}`
                : "No hay más Momentos programados este año"
            }
            note={
              <>
                Solo ustedes ven esta página.{" "}
                <TextLink
                  href="/cuenta"
                  prefetch={false}
                  className="inline-flex min-h-[44px] items-center"
                >
                  Su cuenta y privacidad
                </TextLink>
              </>
            }
          />
        </div>
      </Page>
    </DoorPage>
  );
}

/** The doors' accessible name: whose worlds these are. */
function doorsLabel(children: HomeChild[]) {
  return children.length === 1
    ? `El mundo de ${children[0]!.student.firstName}`
    : "Una puerta por cada hijo";
}

function greeting(now: Date) {
  const h = limaParts(now).hour;
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

function summary(children: HomeChild[]) {
  const arrived = children.filter((c) => c.thisWeek.kind === "entregada");
  const unopened = arrived.filter((c) => !c.window?.opened).length;
  if (children.length === 1) {
    const name = children[0]!.student.firstName;
    if (arrived.length) return `El Momento de ${name} de esta semana ya llegó.`;
    return `Su puerta abre los espacios de ${name}.`;
  }
  if (arrived.length === 0) return "Cada puerta abre los espacios de uno de sus hijos.";
  if (arrived.length === children.length)
    return unopened
      ? `Los Momentos de esta semana ya llegaron; ${numberWord(unopened, false, "m")} sin abrir.`
      : "Los Momentos de esta semana ya llegaron.";
  return `Llegaron ${arrived.length} de ${children.length} Momentos de esta semana.`;
}
