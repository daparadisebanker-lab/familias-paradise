import Link from "next/link";

import { ActivityList, Agenda, Chronicle, MonthView } from "@/components/calendar";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { BackArrow, EmptyState, Eyebrow, Page } from "@/components/ui";
import { WeekRail, railEvent, schoolDays } from "@/components/vivo/time";
import { activitiesFor } from "@/lib/calendar/activities";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_ATTR } from "@/lib/domain/enums";
import type { CalendarEvent } from "@/lib/calendar/types";
import { loadFamilyCalendar } from "@/lib/family/calendar";
import { loadFamilyChronicle } from "@/lib/family/chronicle";
import { formatTime, limaDateKey, tieShortWords } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Calendario" };

/** Said under the month: the school's own dates are not loaded yet. */
const PENDING_NOTE =
  "Las fechas del colegio (bimestres, informes, conferencias, evaluaciones, feriados y el día de cada actividad) aparecerán aquí, cada una con su fuente, cuando el colegio las cargue.";

/**
 * v2 §4 and §6 step 4 · the family calendar: «Lo que viene», «Lo que pasó» (SW-05: the
 * Momentos that arrived, the dates that passed and the announcements, month by month), the month with its marked days
 * (MonthView) and the school's activities of the year, which have no dates yet. Every date
 * is one of the children's (their sections' notices, the school's dates for their stage or
 * grade, the weekly Momento) and carries its source in the family's words (never the name of
 * an internal document). When the school registers a date or a notice, the page refreshes
 * itself (the change feed, /api/cambios) and says «Recién actualizado».
 */
export default async function FamilyCalendarRoute() {
  const actor = await requireConsentedGuardian();
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const calendar = await loadFamilyCalendar(actor, now);
  const children = calendar?.children ?? [];
  const months = calendar && children.length ? await loadFamilyChronicle(actor, calendar, now) : [];
  const names = children.map((c) => c.firstName);
  const stages = [...new Set(children.map((c) => c.stage))];
  const groups = stages.map((stage) => {
    const mine = children.filter((c) => c.stage === stage);
    return {
      stage,
      activities: activitiesFor(
        stage,
        mine.flatMap((c) => (c.grade === null ? [] : [c.grade])),
      ),
    };
  });
  const inYear =
    calendar?.first && calendar.last && today >= calendar.first && today <= calendar.last;

  return (
    <Page stage={children[0] ? STAGE_ATTR[children[0].stage] : undefined} width="page">
      <header className="flex h-[56px] items-center justify-between gap-4">
        <Link
          href="/"
          prefetch={false}
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline transition-state hover:text-stage-deep active:text-stage-deep"
        >
          <BackArrow />
          Inicio
        </Link>
      </header>
      <main className="flex flex-1 flex-col gap-12 pb-16 lg:gap-16">
        <div className="fp-v-split pt-6 lg:pt-12">
          <div className="flex flex-col gap-4">
            <Eyebrow>Calendario · {today.slice(0, 4)}</Eyebrow>
            <h1 className="m-0 max-w-[18ch] font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-60">
              {names.length === 0 ? "Calendario" : `Las fechas de ${joinNames(names)}`}
            </h1>
            <p className="m-0 max-w-[56ch] text-muted lg:text-20 lg:leading-[1.4]">
              {tieShortWords(
                "Cada fecha dice de dónde viene. Los avisos de la sección llegan aquí apenas el colegio los registra.",
              )}
            </p>
            <LiveRefresh
              kinds={["evento"]}
              offsetMs={clockOffsetMs(now)}
              className="min-h-[20px]"
            />
          </div>
          {calendar && children.length > 0 ? (
            <WeekRail
              label="Esta semana"
              today={today}
              nowAt={now.toISOString()}
              nowLabel={formatTime(now)}
              events={thisWeek(calendar.events, today)}
            />
          ) : null}
        </div>

        {!calendar || children.length === 0 ? (
          <EmptyState title="Todavía no hay estudiantes en su cuenta.">
            Si cree que es un error, escríbanos por WhatsApp al 905 474 148.
          </EmptyState>
        ) : (
          <>
            <div data-live-kinds="evento">
              <Agenda audience="familia" events={calendar.events} now={now} />
            </div>
            <Chronicle
              months={months}
              empty="Aquí se irá guardando lo que pase en el año: cada Momento y cada fecha del colegio."
              liveKinds="ventana_entregada comunicado"
            />
            <section data-family-calendar className="border-t border-line pt-8">
              <MonthView
                audience="familia"
                events={calendar.events}
                today={today}
                initialMonth={inYear ? undefined : (calendar.first ?? today).slice(0, 7)}
                min={calendar.first}
                max={calendar.last}
                weekNumbers={calendar.weekNumbers}
                title={`Calendario de ${joinNames(names)}`}
                note={PENDING_NOTE}
              />
            </section>
            <ActivityList
              groups={groups}
              audience="familia"
              className="border-t border-line pt-8"
            />
          </>
        )}
      </main>
    </Page>
  );
}

/** «Valentina», «Valentina y Mateo», «Ana, Luis y Mateo». */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}

/**
 * The week rail's dates (the «vivo» kit's component 4): what falls on this school week's days,
 * each on its first day inside the week, with its own time when it has one.
 */
function thisWeek(events: readonly CalendarEvent[], today: string) {
  const days = schoolDays(today);
  const first = days[0]!;
  const last = days[days.length - 1]!;
  return events
    .filter((e) => e.date <= last && (e.end ?? e.date) >= first)
    .map((e) => railEvent(e.date < first ? first : e.date, e.time, e.title));
}
