import Link from "next/link";

import {
  ButtonLink,
  Eyebrow,
  Page,
  PageFooter,
  Record,
  StageTag,
  TextLink,
  TopBar,
} from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { ActivityStrip, NextMomento } from "@/components/calendar";
import { gradeOfSection } from "@/lib/calendar";
import { activitiesFor } from "@/lib/calendar/activities";
import { YearStrip } from "@/components/viz/familia/YearStrip";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_ATTR, STAGE_LABEL } from "@/lib/domain/enums";
import { capitalise, tutorRoleLine } from "@/lib/family/addressing";
import { loadFamilyYears, yearKnots, type FamilyYear } from "@/lib/family/figures";
import { loadHome, type HomeChild, type ThisWeek } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import {
  formatSection,
  formatShortDate,
  formatThreadLabel,
  formatWeekLabel,
  limaParts,
  numberWord,
  tieShortWords,
} from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { weekAxis } from "@/lib/viz";

import { StateScreen } from "../_components/StateScreen";
import { Espacios } from "./Espacios";

export const metadata = { title: "Inicio" };

/**
 * F01 Inicio, phone first (E6-11; VISUAL_VISION §6). One block per child, each scoped to its
 * own stage colour (data-stage on the block, never the page). Each child opens with the year
 * at a glance (the mini hilo, one link to their year thread), then this week's state. On a
 * tablet a child's year and week sit side by side; from 1024 px two or three children stand
 * side by side, their actions aligned. The dinner questions of the week sit together in one
 * night block. One primary action: open the first window of this week that has not been
 * opened yet (or, failing that, the first one this week). When the next Momento arrives is
 * said once, at the end, as its date block (NextMomento); under it, small, the school's
 * activities of the year for each child's stage (no dates: ActivityStrip). Between the two,
 * the eight espacios of one child as panels (Espacios; `?hijo=` picks the child).
 */
export default async function FamilyHome({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const hijo = (await searchParams).hijo;
  const now = (await requestClock()).now();
  const home = await loadHome(actor, now);
  if (!home) return null;
  const { children } = home;
  const years = await loadFamilyYears(
    actor,
    children.map((c) => c.student.id),
    now,
  );

  const thisWeek = children.filter((c) => c.thisWeek.kind === "entregada" && c.window);
  const primary = thisWeek.find((c) => !c.window!.opened) ?? thisWeek[0] ?? null;
  const several = children.length > 1;
  // The school's activities of the year (no dates), once per stage the children are in, in
  // the children's order so each list stands under its child's column.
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
    <Page width={children.length === 0 ? "column" : "page"}>
      <div className="-mx-6">
        <TopBar right={home.week ? formatWeekLabel(home.week) : formatShortDate(now)} />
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
        <main className="flex flex-1 flex-col">
          <div className="flex flex-col gap-3 pt-6 lg:pt-12">
            <Eyebrow>{formatShortDate(now)}</Eyebrow>
            <h1 className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48 lg:leading-none">
              {greeting(now)}
              {home.guardianName ? `, ${home.guardianName}` : ""}.
            </h1>
            <p className="m-0 text-muted">{summary(children)}</p>
          </div>

          <ul
            className={cn(
              "m-0 flex list-none flex-col p-0 pt-8 lg:pt-12",
              several && "lg:grid lg:gap-x-12",
              several && children.length === 2 && "lg:grid-cols-2",
              several && children.length > 2 && "lg:grid-cols-3",
            )}
          >
            {children.map((c) => (
              <ChildBlock
                key={c.student.id}
                child={c}
                year={years.get(c.student.id) ?? null}
                primary={c === primary}
                column={several}
              />
            ))}
          </ul>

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
              className="-mx-6 mt-12 flex flex-col gap-3 bg-night px-6 py-12 text-on-night tablet:mx-0 tablet:px-8 lg:px-12"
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

          {home.nextArrival ? (
            <NextMomento
              at={home.nextArrival}
              now={now}
              className={cn("pt-12", thisWeek.length === 0 && "border-t border-line pt-8")}
            />
          ) : null}

          <TextLink
            href="/calendario"
            prefetch={false}
            className="inline-flex min-h-[44px] items-center self-start pt-4"
            data-calendar-link
          >
            Ver el calendario de la familia
          </TextLink>

          <Espacios
            actor={actor}
            now={now}
            items={children.map((c) => c.student)}
            selectedId={typeof hijo === "string" ? hijo : null}
          />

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
  );
}

/** The mono line under a child's strip: how many windows so far, and where the year is. */
function yearLine(year: FamilyYear) {
  const n = year.windows.length;
  const last = year.weeks.at(-1)?.number ?? 0;
  const count =
    n === 0
      ? "Todavía ningún Momento"
      : `${numberWord(n, true, "m")} ${n === 1 ? "Momento" : "Momentos"}`;
  if (year.today === null) return `${count} en el año`;
  if (year.today === 0) return `${count} · el año empieza pronto`;
  return `${count} · Sem\u00a0${year.today} de ${last}`;
}

function ChildBlock({
  child,
  year,
  primary,
  column,
}: {
  child: HomeChild;
  year: FamilyYear | null;
  primary: boolean;
  /** One of several children: from 1024 px the block is a column beside the others. */
  column: boolean;
}) {
  const { student, window, thisWeek, yearCount } = child;
  const isThisWeek = thisWeek.kind === "entregada" && window !== null;
  // The student's own words (Global Secondary) are quoted, in italic: something said.
  const ownWords = window?.draftedBy === "student";
  const name = (
    <h2
      id={`hijo-${student.id}`}
      className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em] lg:text-38 lg:leading-[1.08]"
    >
      {window ? (
        <Link
          href={`/ventana/${window.id}`}
          prefetch={false}
          className="inline-flex min-h-[44px] items-center underline decoration-line decoration-1 underline-offset-[6px] transition-state hover:text-stage-deep hover:decoration-current active:text-stage-deep"
        >
          {student.firstName}
        </Link>
      ) : (
        student.firstName
      )}
    </h2>
  );
  return (
    <li
      data-stage={STAGE_ATTR[student.stage]}
      aria-labelledby={`hijo-${student.id}`}
      className={cn(
        "flex min-w-0 flex-col gap-6 border-t border-line py-8",
        "tablet:grid tablet:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] tablet:gap-8",
        column ? "lg:flex lg:gap-8" : "lg:gap-12",
      )}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-3">
          {name}
          <StageTag>
            {formatSection(student.sectionName)} · {STAGE_LABEL[student.stage]}
          </StageTag>
        </div>
        {year ? (
          <YearStrip
            weeks={weekAxis(year.weeks, year.today)}
            knots={yearKnots(year)}
            today={year.today}
            href={`/hilo/${student.id}`}
            label={`Ver el hilo de ${student.firstName}`}
            caption={yearLine(year)}
          />
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {window ? (
          <div className="flex flex-col gap-3">
            <Eyebrow>
              {isThisWeek
                ? `Momento de esta semana · ${formatThreadLabel(window.week)}`
                : `Último Momento · ${formatThreadLabel(window.week)}`}
            </Eyebrow>
            {ownWords ? (
              <p className="hang-quote m-0 font-voice text-24 leading-[1.2] font-medium italic">
                «{window.moment}»
              </p>
            ) : (
              <p className="m-0 font-voice text-24 leading-[1.15] font-semibold">{window.moment}</p>
            )}
          </div>
        ) : null}

        <WeekLine thisWeek={thisWeek} child={child} />

        {isThisWeek || yearCount > 1 ? (
          <div className="mt-auto flex flex-col gap-1 pt-2" data-print="hide">
            {isThisWeek ? (
              <ButtonLink
                href={`/ventana/${window.id}`}
                prefetch={false}
                variant={primary ? "primary" : "secondary"}
              >
                Ver el Momento de {student.firstName}
              </ButtonLink>
            ) : null}
            {yearCount > 1 ? (
              <TextLink href={`/hilo/${student.id}`} prefetch={false} className="self-start py-3">
                Ver los {yearCount} Momentos de este año
              </TextLink>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Why there is no window this week, when that needs saying. A window on its way is not
 * repeated per child: the «Próximo Momento» block says once when the next one arrives.
 */
function WeekLine({ thisWeek, child }: { thisWeek: ThisWeek; child: HomeChild }) {
  const name = child.student.firstName;
  const tutor = tutorRoleLine(child.student.tutorTitle);
  let text: string | null = null;
  switch (thisWeek.kind) {
    case "entregada":
      text = child.window!.opened ? null : "Todavía no lo abren.";
      break;
    case "en_camino":
      text = null;
      break;
    case "feriado":
      text = thisWeek.label
        ? `Esta semana no hay Momento: ${thisWeek.label.toLocaleLowerCase("es-PE")}.`
        : "Esta semana no hay Momento: no hay clases.";
      break;
    case "sin_ventana":
      text = {
        retirada: `El Momento de esta semana fue retirado por ${tutor}. Si desea saber más, puede escribirle.`,
        ausente: `${name} no asistió esta semana, así que no hay Momento. El próximo llega como siempre.`,
        sin_clases: `La sección de ${name} no tuvo clases esta semana, así que no hay Momento.`,
        ninguna: `Esta semana no hay Momento de ${name}. ${capitalise(tutor)} no registró un momento para compartir.`,
      }[thisWeek.reason];
      break;
    case "fuera_de_calendario":
      text = child.window ? null : `Los Momentos de ${name} empiezan con el año escolar.`;
      break;
  }
  if (!text && !child.window) text = `Todavía no hay Momentos de ${name} este año.`;
  return text ? <p className="m-0 text-muted">{tieShortWords(text)}</p> : null;
}

function greeting(now: Date) {
  const h = limaParts(now).hour;
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

function summary(children: HomeChild[]) {
  const arrived = children.filter((c) => c.thisWeek.kind === "entregada");
  if (children.length === 1) {
    return arrived.length
      ? `El Momento de ${children[0]!.student.firstName} de esta semana ya llegó.`
      : `Aquí está el último Momento de ${children[0]!.student.firstName}.`;
  }
  if (arrived.length === 0) return "Aquí están los últimos Momentos de sus hijos.";
  if (arrived.length === children.length) return "Los Momentos de esta semana ya llegaron.";
  return `Llegaron ${arrived.length} de ${children.length} Momentos de esta semana.`;
}
