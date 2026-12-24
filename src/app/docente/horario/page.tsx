import Link from "next/link";
import type { CSSProperties } from "react";

import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { StageIcon } from "@/components/stage/icons/StageIcon";
import { Eyebrow, Record, cn } from "@/components/ui";
import { ArrowCircle, Pill } from "@/components/vivo";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { formatLongDate, formatSection, formatTime, limaParts } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { bellInstant, WEEKDAY_NAMES, WEEKDAYS } from "@/lib/timetable/model";
import { loadTeacherWeek, loadTimetableSections } from "@/lib/timetable/store";

export const metadata = { title: "Horario" };

const hour = (h: string) => formatTime(bellInstant("2027-01-04", h));

/**
 * SW-07 · the person's own week: every hour they teach, in every section and stage, in one
 * list per day; then the sections' timetables, which a coordinator edits.
 */
export default async function TimetablesPage() {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const [mine, sections] = await Promise.all([
    loadTeacherWeek(actor, now),
    loadTimetableSections(actor, now),
  ]);
  const p = limaParts(now);
  const at = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  const today = mine.filter((h) => h.weekday === p.weekday);
  const running = today.find((h) => h.start <= at && at < h.end);
  const next = today.find((h) => h.start > at);
  const edits = sections.some((s) => s.edits);
  return (
    <main
      className={cn("flex flex-col gap-12 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}
      data-live-kinds="horario"
    >
      <StaffPageHead
        icon="resumen"
        eyebrow={`Horario · ${formatLongDate(now)}`}
        title={
          running
            ? `Ahora: ${running.title}, ${formatSection(running.section)}`
            : next
              ? `Sigue ${next.title}, ${formatSection(next.section)}`
              : mine.length
                ? "Hoy no le quedan clases."
                : "Los horarios de las secciones"
        }
        lead={
          !running && next
            ? `Empieza a las ${hour(next.start).replace(/\.$/, "")}. Abajo, sus horas en todas las secciones.`
            : mine.length
              ? "Sus horas en todas las secciones, según el horario publicado."
              : "Un solo formato para todas las secciones, con lo que ya se publicó."
        }
        meet={{ icon: "calendario", words: "La familia ve el horario de su hijo en Inicio" }}
      />
      {mine.length ? (
        <section
          aria-label="Mi semana"
          className="grid grid-cols-1 gap-8 md:grid-cols-3 lg:grid-cols-5 lg:gap-4"
        >
          {WEEKDAYS.map((d) => {
            const hours = mine.filter((h) => h.weekday === d);
            return (
              <div
                key={d}
                data-day={d}
                // On a phone the week starts today.
                style={{ "--o": p.weekday <= 5 ? (d - p.weekday + 5) % 5 : d } as CSSProperties}
                className="flex min-w-0 flex-col gap-3 max-md:[order:var(--o)]"
              >
                <h2 className="m-0 text-16 font-semibold">
                  {d === p.weekday ? <Pill>{WEEKDAY_NAMES[d]} · hoy</Pill> : WEEKDAY_NAMES[d]}
                </h2>
                {hours.length === 0 ? <p className="m-0 text-muted">Sin clases</p> : null}
                <ol className="m-0 flex list-none flex-col gap-1 p-0">
                  {hours.map((h) => {
                    const on = d === p.weekday && h === running;
                    return (
                      <li
                        key={h.start}
                        data-stage={STAGE_ATTR[h.stage]}
                        data-running={on ? "" : undefined}
                        className={cn(
                          "flex flex-col gap-1 rounded-block p-3",
                          on ? "bg-night text-on-night" : "bg-paper",
                        )}
                      >
                        <Record tone={on ? "on-night" : "muted"}>{hour(h.start)}</Record>
                        <span className="leading-[1.25] font-semibold">{h.title}</span>
                        <span className={cn("text-14", on ? "text-on-night-muted" : "text-muted")}>
                          {[formatSection(h.section), h.room].filter(Boolean).join(" · ")}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </section>
      ) : null}
      <section className="flex flex-col gap-2">
        <Eyebrow as="h2">
          {edits ? "Las secciones de su etapa" : "El horario de sus secciones"}
        </Eyebrow>
        {sections.length === 0 ? (
          <p className="m-0 text-muted">No tiene secciones asignadas.</p>
        ) : (
          <ul className="m-0 list-none border-b border-line p-0" data-timetable-sections>
            {sections.map((s) => (
              <li key={s.id} className="border-t border-line">
                <Link
                  href={`/docente/horario/${s.id}`}
                  prefetch={false}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 py-4 text-night no-underline transition-state hover:bg-paper"
                >
                  <StageIcon name="seccion" stage={s.stage} size={24} />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-20 font-semibold">{formatSection(s.name)}</span>
                    <Record>
                      {s.published
                        ? `Publicado, rige desde el ${formatLongDate(new Date(`${s.published}T12:00:00-05:00`))}`
                        : "Sin horario publicado"}
                      {s.draft && s.edits ? " · hay un borrador" : ""}
                    </Record>
                  </span>
                  <ArrowCircle />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
