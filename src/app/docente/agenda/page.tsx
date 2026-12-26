import { Agenda, Chronicle } from "@/components/calendar";
import { DateBlock } from "@/components/calendar/DateBlock";
import { AnnouncementCard } from "@/components/comunicados/AnnouncementCard";
import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { Record, TextLink, cn } from "@/components/ui";
import { PillSwitch } from "@/components/vivo";
import { mySections } from "@/lib/academics/attendance";
import { loadEvents } from "@/lib/academics/events";
import { audienceWords, KIND_LABEL } from "@/lib/announcements/model";
import { loadCurrentAnnouncements, loadReceivedAnnouncements } from "@/lib/announcements/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { byMonth, passed } from "@/lib/calendar/chronicle";
import {
  eventSourceLine,
  forViewer,
  gradeOfSection,
  mergeSources,
  upcoming,
} from "@/lib/calendar/events";
import { sameDay } from "@/lib/calendar/same-day";
import { schoolCalendar } from "@/lib/calendar/sources";
import { EVENT_KIND_LABEL } from "@/lib/calendar/types";
import { formatLongDate, formatSection, limaDateKey } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Agenda" };

/**
 * SW-05 · the school year as the family reads it, from the staff's side: what comes, the days
 * with more than one thing (so a new date is chosen knowing it), and what happened, month by
 * month. One section or the whole school; the same records the families' calendar draws.
 */
export default async function StaffAgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string | string[] }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const [sections, registered, announcements, received] = await Promise.all([
    mySections(actor),
    loadEvents(actor, { from: `${today.slice(0, 4)}-01-01`, limit: 500 }),
    loadCurrentAnnouncements(actor, now),
    loadReceivedAnnouncements(actor, now, 100),
  ]);
  const asked = (await searchParams).seccion;
  const section = sections.find((s) => s.id === asked) ?? null;
  const all = mergeSources(schoolCalendar(), registered);
  const events = section
    ? forViewer(all, {
        stage: section.stage,
        grade: gradeOfSection(section.name),
        sectionId: section.id,
        sectionName: section.name,
      })
    : all;
  const together = sameDay(upcoming(events, now, events.length));
  const months = byMonth([
    ...received.map((a) => ({
      id: a.id,
      date: a.from,
      kind: `${KIND_LABEL[a.kind]} del colegio`,
      title: a.title,
      body: a.body,
      source: audienceWords(a),
    })),
    ...passed(events, now).map((e) => ({
      id: e.id,
      date: e.date,
      end: e.end,
      kind: EVENT_KIND_LABEL[e.kind],
      title: e.title,
      body: e.body,
      source: eventSourceLine(e, "personal"),
    })),
  ]);
  return (
    <main className={cn("flex flex-col gap-12 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="calendario"
        eyebrow={`Agenda · ${formatLongDate(now)}`}
        title={section ? `El año de ${formatSection(section.name)}` : "El año del colegio"}
        lead="Lo que viene y lo que ya pasó, con los mismos registros que lee la familia."
        meet={{ icon: "calendario", words: "La familia lo ve en Calendario" }}
      >
        {sections.length ? (
          <PillSwitch
            label="Qué agenda ver"
            items={[
              { href: "/docente/agenda", label: "Todo el colegio", current: !section },
              ...sections.map((s) => ({
                href: `/docente/agenda?seccion=${s.id}`,
                label: formatSection(s.name),
                current: section?.id === s.id,
              })),
            ]}
          />
        ) : null}
        <TextLink
          href="/docente/avisos"
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Registrar una fecha o un aviso
        </TextLink>
      </StaffPageHead>

      <div data-live-kinds="evento">
        <Agenda audience="personal" events={events} now={now} limit={8} />
      </div>

      {together.length ? (
        <section aria-labelledby="mismo-dia" className="flex flex-col gap-4" data-same-day>
          <h2 id="mismo-dia" className="m-0 text-20 font-semibold">
            Coinciden el mismo día
          </h2>
          <ul className="m-0 list-none border-b border-line p-0">
            {together.map((d) => (
              <li
                key={d.date}
                className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 border-t border-line py-4"
              >
                <DateBlock date={d.date} size="sm" surface="paper" weekday even />
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {d.events.map((e) => (
                    <li key={e.id}>
                      <Record>{EVENT_KIND_LABEL[e.kind]}</Record>
                      <span className="font-medium">{e.title}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {announcements.length ? (
        <section
          aria-labelledby="comunicados"
          className="flex flex-col gap-4"
          data-live-kinds="comunicado"
        >
          <h2 id="comunicados" className="m-0 text-20 font-semibold">
            Lo que las familias reciben ahora
          </h2>
          <ul className="m-0 grid list-none gap-6 p-0 lg:grid-cols-2">
            {announcements.map((a) => (
              <li key={a.id} className="flex flex-col gap-2">
                <AnnouncementCard a={a} />
                <Record>{audienceWords(a)}</Record>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Chronicle months={months} empty="Todavía no pasó ninguna fecha registrada este año." />
    </main>
  );
}
