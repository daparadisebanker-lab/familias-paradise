import Link from "next/link";

import {
  ButtonLink,
  Eyebrow,
  FamilyScreen,
  PageFooter,
  Record,
  StageTag,
  TextLink,
  TopBar,
} from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_ATTR, STAGE_LABEL } from "@/lib/domain/enums";
import { capitalise, tutorRoleLine } from "@/lib/family/addressing";
import { loadHome, type HomeChild, type ThisWeek } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import {
  formatSection,
  formatShortDate,
  formatThreadLabel,
  formatWeekLabel,
  limaParts,
  tieShortWords,
} from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { StateScreen } from "../_components/StateScreen";

export const metadata = { title: "Inicio" };

/**
 * F01 Inicio, phone first (E6-11). One block per child, each scoped to its own stage colour
 * (data-stage on the block, never the page). The dinner questions of the week sit together
 * in one night block. One primary action: open the first window of this week that has not
 * been opened yet (or, failing that, the first one this week). Each child's name links to
 * their latest window; when the next one arrives is said once, in the footer.
 */
export default async function FamilyHome() {
  const actor = await requireConsentedGuardian();
  const now = (await requestClock()).now();
  const home = await loadHome(actor, now);
  if (!home) return null;
  const { children } = home;

  const thisWeek = children.filter((c) => c.thisWeek.kind === "entregada" && c.window);
  const primary = thisWeek.find((c) => !c.window!.opened) ?? thisWeek[0] ?? null;

  return (
    <FamilyScreen>
      <TopBar right={home.week ? formatWeekLabel(home.week) : formatShortDate(now)} />
      {children.length === 0 ? (
        <main className="flex flex-1 flex-col">
          {home.pendingLinks > 0 ? (
            <StateScreen eyebrow="Inicio" title="Estamos confirmando sus datos." role="status">
              El colegio está verificando que usted es apoderado o apoderada. Cuando termine, aquí
              verá la ventana de cada semana. No necesita hacer nada más.
            </StateScreen>
          ) : (
            <StateScreen eyebrow="Inicio" title="Todavía no hay estudiantes en su cuenta.">
              Si cree que es un error, escríbanos por WhatsApp al 905 474 148.
            </StateScreen>
          )}
        </main>
      ) : (
        <main className="flex flex-1 flex-col">
          <div className="flex flex-col gap-3 px-6 pt-6">
            <Eyebrow>{formatShortDate(now)}</Eyebrow>
            <h1 className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
              {greeting(now)}
              {home.guardianName ? `, ${home.guardianName}` : ""}.
            </h1>
            <p className="m-0 text-muted">{summary(children)}</p>
          </div>

          <ul className="m-0 flex list-none flex-col p-0 pt-8">
            {children.map((c) => (
              <ChildBlock key={c.student.id} child={c} primary={c === primary} />
            ))}
          </ul>

          {home.pendingLinks > 0 ? (
            <p className="m-0 px-6 pt-8 text-14 text-muted">
              {home.pendingLinks === 1
                ? "Hay un estudiante más que el colegio todavía está verificando. Aparecerá aquí cuando termine."
                : "Hay estudiantes que el colegio todavía está verificando. Aparecerán aquí cuando termine."}
            </p>
          ) : null}

          {thisWeek.length > 0 ? (
            <section
              data-print="night"
              className="mt-12 flex flex-col gap-3 bg-night px-6 py-12 text-on-night"
            >
              <Eyebrow as="h2" tone="on-night">
                {thisWeek.length === 1 ? "Para la cena" : "Para la cena, una por cada uno"}
              </Eyebrow>
              <div className="flex flex-col gap-6">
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
        </main>
      )}
      <PageFooter
        record={
          home.nextArrival
            ? `La próxima ventana llega ${formatArrival(home.nextArrival, now)}`
            : "No hay más ventanas programadas este año"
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
    </FamilyScreen>
  );
}

function ChildBlock({ child, primary }: { child: HomeChild; primary: boolean }) {
  const { student, window, thisWeek, yearCount } = child;
  const isThisWeek = thisWeek.kind === "entregada" && window !== null;
  // The student's own words (Global Secondary) are quoted, in italic: something said.
  const ownWords = window?.draftedBy === "student";
  const name = (
    <h2
      id={`hijo-${student.id}`}
      className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]"
    >
      {window ? (
        <Link
          href={`/ventana/${window.id}`}
          prefetch={false}
          className="underline decoration-line decoration-1 underline-offset-[6px] transition-state hover:text-stage-deep hover:decoration-current active:text-stage-deep"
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
      className="mx-6 flex flex-col gap-4 border-t border-line py-8"
    >
      <div className="flex flex-col gap-3">
        {name}
        <StageTag>
          {formatSection(student.sectionName)} · {STAGE_LABEL[student.stage]}
        </StageTag>
      </div>

      {window ? (
        <div className="flex flex-col gap-3">
          <Eyebrow>
            {isThisWeek
              ? `Ventana de esta semana · ${formatThreadLabel(window.week)}`
              : `Última ventana · ${formatThreadLabel(window.week)}`}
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
        <div className="flex flex-col gap-1 pt-2" data-print="hide">
          {isThisWeek ? (
            <ButtonLink
              href={`/ventana/${window.id}`}
              prefetch={false}
              variant={primary ? "primary" : "secondary"}
            >
              Abrir la ventana de {student.firstName}
            </ButtonLink>
          ) : null}
          {yearCount > 1 ? (
            <TextLink href={`/hilo/${student.id}`} prefetch={false} className="self-start py-3">
              Ver las {yearCount} ventanas de este año
            </TextLink>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/**
 * Why there is no window this week, when that needs saying. A window on its way is not
 * repeated per child: the footer says once when the next one arrives.
 */
function WeekLine({ thisWeek, child }: { thisWeek: ThisWeek; child: HomeChild }) {
  const name = child.student.firstName;
  const tutor = tutorRoleLine(child.student.tutorTitle);
  let text: string | null = null;
  switch (thisWeek.kind) {
    case "entregada":
      text = child.window!.opened ? null : "Todavía no la abren.";
      break;
    case "en_camino":
      text = null;
      break;
    case "feriado":
      text = thisWeek.label
        ? `Esta semana no hay ventana: ${thisWeek.label.toLocaleLowerCase("es-PE")}.`
        : "Esta semana no hay ventana: no hay clases.";
      break;
    case "sin_ventana":
      text = {
        retirada: `La ventana de esta semana fue retirada por ${tutor}. Si desea saber más, puede escribirle.`,
        ausente: `${name} no asistió esta semana, así que no hay ventana. La próxima llega como siempre.`,
        sin_clases: `La sección de ${name} no tuvo clases esta semana, así que no hay ventana.`,
        ninguna: `Esta semana no hay ventana de ${name}. ${capitalise(tutor)} no registró un momento para compartir.`,
      }[thisWeek.reason];
      break;
    case "fuera_de_calendario":
      text = child.window ? null : `Las ventanas de ${name} empiezan con el año escolar.`;
      break;
  }
  if (!text && !child.window) text = `Todavía no hay ventanas de ${name} este año.`;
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
      ? `La ventana de ${children[0]!.student.firstName} de esta semana ya llegó.`
      : `Aquí está la última ventana de ${children[0]!.student.firstName}.`;
  }
  if (arrived.length === 0) return "Aquí están las últimas ventanas de sus hijos.";
  if (arrived.length === children.length) return "Las ventanas de esta semana ya llegaron.";
  return `Llegaron ${arrived.length} de ${children.length} ventanas de esta semana.`;
}
