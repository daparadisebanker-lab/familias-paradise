import { redirect } from "next/navigation";
import { z } from "zod";

import { ActivityStrip } from "@/components/calendar";
import { markAnnouncementSeenAction } from "@/components/comunicados/actions";
import { AnnouncementPopUp } from "@/components/comunicados/AnnouncementPopUp";
import { DoorPage, StageDoors } from "@/components/stage";
import { Eyebrow, Page, PageFooter, TextLink, TopBar } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { Greeting, MessageCard, NextMomentoDay } from "@/components/vivo";
import { loadPopUp } from "@/lib/announcements/store";
import { gradeOfSection } from "@/lib/calendar";
import { activitiesFor } from "@/lib/calendar/activities";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { buildDoors, loadDoorFacts } from "@/lib/family/doors";
import { loadFamilyYears } from "@/lib/family/figures";
import { loadToday } from "@/lib/family/today";
import { loadHome, type HomeChild } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import { formatShortDate, formatWeekLabel, limaParts, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { Today } from "./Today";

import { StateScreen } from "../_components/StateScreen";

export const metadata = { title: "Inicio" };

/**
 * F01 Inicio, phone first (DESIGN_GUIDE §13). The host: cream and night, calm, the same for
 * every family. The event is the doors, one per child: each opens that child's stage world
 * (/espacios/[id]), says one live line from a real record with its date and source, this
 * week's Momento (and a second, smaller target that opens it) and the stage's own lead figure.
 * Above them only «Hoy» (what waits for this family, each child's hour, the next date) and the greeting (the «vivo» kit's oversized one, with one status line); below them, quietly, the dinner questions of the week, when
 * the next Momento arrives (a giant day numeral), the family calendar and the school's activities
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
  const [years, facts, today, popUp] = await Promise.all([
    loadFamilyYears(actor, ids, now),
    loadDoorFacts(actor, children, now),
    loadToday(actor, now),
    loadPopUp(actor, now),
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
            <Greeting
              className="pt-6 lg:pt-12"
              eyebrow={formatShortDate(now)}
              hello={greeting(now)}
              name={home.guardianName}
              status={summary(children)}
            />

            <Today lines={today} className="pt-8" />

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
                className="-mx-6 mt-12 flex flex-col gap-3 surface-night px-6 py-12 text-on-night tablet:mx-0 tablet:rounded-panel tablet:px-8 lg:mt-16 lg:px-12"
              >
                <Eyebrow as="h2" tone="on-night">
                  {thisWeek.length === 1 ? "Para la cena" : "Para la cena, una por cada uno"}
                </Eyebrow>
                {/* One message card per child (the «vivo» kit's component 7): the child's
                    stage tint, the question or the home task, one action: the Momento. */}
                <ul
                  className={cn(
                    "m-0 grid list-none grid-cols-1 gap-2 p-0",
                    thisWeek.length > 1 && "lg:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]",
                  )}
                >
                  {thisWeek.map((c) => {
                    // A question is said (italic, «»); an Early Years home task is asserted.
                    const task = c.window!.variant === "early_years";
                    return (
                      <li
                        key={c.student.id}
                        data-stage={STAGE_ATTR[c.student.stage]}
                        className="flex min-w-0"
                      >
                        <MessageCard
                          className="flex-1"
                          from={c.student.firstName}
                          action={{
                            href: `/ventana/${c.window!.id}`,
                            label: `Ver el Momento de ${c.student.firstName}`,
                          }}
                          data-dinner={c.student.id}
                        >
                          {task ? (
                            c.window!.question
                          ) : (
                            <span className="italic">«{c.window!.question}»</span>
                          )}
                        </MessageCard>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            <div
              className={cn(
                "flex flex-col gap-2 tablet:flex-row tablet:items-end tablet:justify-between tablet:gap-8",
                thisWeek.length === 0 ? "mt-12 border-t border-line pt-8 lg:mt-16" : "pt-12",
              )}
            >
              {home.nextArrival ? <NextMomentoDay at={home.nextArrival} now={now} /> : null}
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
            <div data-live-kinds="comunicado">
              <AnnouncementPopUp announcement={popUp} seen={markAnnouncementSeenAction} />
            </div>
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
