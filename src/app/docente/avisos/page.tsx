import { StaffPageHead } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { SectionSwitch, switchSections } from "@/components/docente/SectionSwitch";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { StageIcon } from "@/components/stage/icons/StageIcon";
import { EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { mySections } from "@/lib/academics/attendance";
import { loadEvents } from "@/lib/academics/events";
import { eventSourceLine, EVENT_KIND_SHORT, type CalendarEvent } from "@/lib/calendar";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatSection, formatShortDate, limaDateKey } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { NoticeForm } from "./NoticeForm";

export const metadata = { title: "Avisos" };

/**
 * v2 §5 · a teacher adds a date or a notice for a section they work in, and sees what
 * already reaches that section from today on (their own and the school's). The calendar
 * screens read the same rows (CalendarEvent, src/lib/academics/events.ts).
 */
export default async function NoticesPage({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string | string[] }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const sections = await mySections(actor);
  const asked = (await searchParams).seccion;
  const section = sections.find((s) => s.id === asked) ?? sections[0] ?? null;
  const events = section
    ? await loadEvents(actor, { from: today, sectionId: section.id, limit: 20 })
    : [];

  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="aviso"
        eyebrow={`Avisos y fechas · ${formatShortDate(today)}`}
        title={section ? `Para las familias de ${formatSection(section.name)}` : "Avisos y fechas"}
        lead="Lo que publique aquí llega solo a las familias de esta sección, con su nombre y la fecha en que lo registró."
        meet={{
          icon: "calendario",
          words: "Llega al Calendario de las familias de la sección",
          stage: section?.stage ?? "host",
        }}
      >
        <SectionSwitch
          sections={switchSections(sections)}
          current={section?.id ?? null}
          base="/docente/avisos"
        />
      </StaffPageHead>

      {!section ? (
        <EmptyState title="No tiene secciones asignadas.">
          Cuando coordinación le asigne una sección, podrá publicar avisos aquí.
        </EmptyState>
      ) : (
        <SectionFrame
          stage={section.stage}
          section={section.name}
          role={section.tutor ? "tutor" : "teacher"}
          counts={[
            {
              icon: "calendario",
              text:
                events.length === 0
                  ? "Sin fechas desde hoy"
                  : events.length === 1
                    ? "Una fecha por venir"
                    : `${events.length} fechas por venir`,
            },
          ]}
        >
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
            <section aria-labelledby="nuevo" className="flex min-w-0 flex-col gap-6">
              <h2 id="nuevo" className="m-0 flex items-center gap-3 text-20 font-semibold">
                <StageIcon name="aviso" stage={section.stage} size={24} />
                Nuevo aviso o fecha
              </h2>
              <NoticeForm key={section.id} sectionId={section.id} today={today} />
            </section>
            <section aria-labelledby="proximas" className="flex min-w-0 flex-col gap-3">
              <Eyebrow as="h2">
                <span id="proximas">Lo que viene para la sección</span>
              </Eyebrow>
              {events.length === 0 ? (
                <p className="m-0 text-muted">Todavía no hay fechas ni avisos desde hoy.</p>
              ) : (
                <ul className="m-0 list-none border-b border-line p-0" data-section-events>
                  {events.map((e) => (
                    <EventRow key={e.id} event={e} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        </SectionFrame>
      )}
    </main>
  );
}

function EventRow({ event: e }: { event: CalendarEvent }) {
  const when = e.end
    ? `${formatShortDate(e.date)} al ${formatShortDate(e.end)}`
    : `${formatShortDate(e.date)}${e.time ? ` · ${e.time}` : ""}`;
  return (
    <li className="flex flex-col gap-1 border-t border-line py-4">
      <Record>
        {EVENT_KIND_SHORT[e.kind]} · {when}
      </Record>
      <p className="m-0 text-16 font-semibold">{e.title}</p>
      {e.body ? <p className="m-0 text-muted">{e.body}</p> : null}
      <Record>{eventSourceLine(e, "personal")}</Record>
    </li>
  );
}
