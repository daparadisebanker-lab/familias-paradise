import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { StaffPageHead } from "@/components/docente/parts";
import { BlockForm, PublishForm, StartDraftForm } from "@/components/horario/EditorForms";
import { nowMark } from "@/components/horario/now";
import { BlockWords, WeekGrid } from "@/components/horario/WeekGrid";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EmptyState, FlagBlock, Record, TextLink, cn } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatLongDate, formatSection, limaDateKey, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { hoursPerCourse, hoursWords, WEEKDAY_NAMES } from "@/lib/timetable/model";
import { loadEditor, loadTimetable, loadTimetableSections } from "@/lib/timetable/store";

export const metadata = { title: "Horario" };

const long = (day: string) => formatLongDate(new Date(`${day}T12:00:00-05:00`));

/**
 * SW-07 · one section's timetable. Its coordinator prepares the next version as a draft: each
 * hour opens a form beside the week, clashes with other sections are marked as they appear,
 * and publishing sends the whole version to families and teachers at once.
 */
export default async function SectionTimetablePage({
  params,
  searchParams,
}: {
  params: Promise<{ seccion: string }>;
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const id = z.uuid().safeParse((await params).seccion);
  if (!id.success) notFound();
  const now = (await requestClock()).now();
  const section = (await loadTimetableSections(actor, now)).find((s) => s.id === id.data);
  if (!section) notFound();
  const query = await searchParams;
  const name = formatSection(section.name);
  const main = cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER);
  const back = (
    <TextLink href="/docente/horario" className="inline-flex min-h-[44px] items-center self-start">
      Todos los horarios
    </TextLink>
  );

  const editor = section.edits ? await loadEditor(actor, section) : null;
  if (editor?.draft && query.editar) {
    const { draft, clashes, courses, teachers } = editor;
    const base = `/docente/horario/${section.id}?editar=1`;
    const [w, pos] = String(query.celda ?? "")
      .split("-")
      .map(Number);
    const period = draft.periods.find((p) => p.position === pos && p.kind === "clase");
    const chosen = period && w && w >= 1 && w <= 5 ? { weekday: w, period } : null;
    const hours = hoursPerCourse(courses, draft.blocks);
    const clashAt = (weekday: number, position: number) =>
      clashes.filter((c) => c.weekday === weekday && c.position === position);
    return (
      <main className={main}>
        <StaffPageHead
          icon="resumen"
          eyebrow={`Horario · ${name} · Borrador`}
          title={
            clashes.length === 0
              ? "Sin cruces con otras secciones."
              : clashes.length === 1
                ? "Hay un cruce por resolver."
                : `Hay ${numberWord(clashes.length, false, "m")} cruces por resolver.`
          }
          lead="Elija una hora para cambiarla. Nadie más ve el borrador hasta que lo publique."
        >
          <TextLink
            href={`/docente/horario/${section.id}`}
            className="inline-flex min-h-[44px] items-center self-start"
          >
            Ver el horario publicado
          </TextLink>
        </StaffPageHead>
        {clashes.length ? (
          <FlagBlock title="La misma persona o el mismo ambiente, a la misma hora">
            <ul className="m-0 flex list-none flex-col gap-1 p-0" data-clashes>
              {clashes.map((c) => (
                <li key={`${c.weekday}-${c.position}-${c.kind}-${c.section}`}>
                  <Link
                    href={`${base}&celda=${c.weekday}-${c.position}`}
                    scroll={false}
                    className="inline-flex min-h-[44px] items-center underline underline-offset-4"
                  >
                    {WEEKDAY_NAMES[c.weekday]},{" "}
                    {draft.periods.find((p) => p.position === c.position)?.label}: {c.who} también
                    está en {formatSection(c.section)}
                  </Link>
                </li>
              ))}
            </ul>
          </FlagBlock>
        ) : null}
        <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
          <WeekGrid
            t={draft}
            now={null}
            caption={`Borrador del horario de ${name}`}
            cell={(b, at) => {
              const clash = clashAt(at.weekday, at.position)[0];
              const current = chosen?.weekday === at.weekday && pos === at.position;
              return (
                <Link
                  href={`${base}&celda=${at.weekday}-${at.position}`}
                  scroll={false}
                  prefetch={false}
                  className="fp-week-cell"
                  data-cell={`${at.weekday}-${at.position}`}
                  data-clash={clash ? "" : undefined}
                  aria-current={current ? "true" : undefined}
                >
                  <BlockWords block={b} />
                  {clash ? (
                    <span className="text-14 text-danger">
                      Cruce con {formatSection(clash.section)}
                    </span>
                  ) : null}
                </Link>
              );
            }}
          />
          <div className="flex flex-col gap-8 max-xl:order-first xl:sticky xl:top-6">
            {chosen ? (
              <BlockForm
                key={`${chosen.weekday}-${chosen.period.position}`}
                sectionId={section.id}
                timetableId={draft.id}
                weekday={chosen.weekday}
                position={chosen.period.position}
                block={
                  draft.blocks.find(
                    (b) => b.weekday === chosen.weekday && b.position === chosen.period.position,
                  ) ?? null
                }
                courses={courses}
                teachers={teachers}
                title={`${WEEKDAY_NAMES[chosen.weekday]}, ${chosen.period.label}`}
              />
            ) : (
              <PublishForm id={draft.id} startsOn={draft.startsOn} today={limaDateKey(now)} />
            )}
            <section aria-labelledby="horas" className="flex flex-col gap-2">
              <h2 id="horas" className="m-0 text-16 font-semibold">
                Horas por curso
              </h2>
              <ul className="m-0 list-none border-b border-line p-0" data-hours>
                {hours.map((h) => (
                  <li
                    key={h.id}
                    className="flex justify-between gap-4 border-t border-line py-2 text-14"
                  >
                    <span>{h.name}</span>
                    <span className={h.off ? "text-right font-semibold" : "text-right text-muted"}>
                      {hoursWords(h)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </main>
    );
  }

  const t = await loadTimetable(actor, section.id, now);
  return (
    <main className={main} data-live-kinds="horario">
      <StaffPageHead
        icon="resumen"
        eyebrow={`Horario · ${name}`}
        title={t ? `La semana de ${name}` : `${name} todavía no tiene horario.`}
        lead={
          t
            ? `Rige desde el ${long(t.startsOn)}. Las familias y los docentes ven este mismo horario.`
            : "Cuando coordinación lo publique, aparecerá aquí."
        }
      >
        {back}
        {section.edits ? (
          editor?.draft ? (
            <TextLink
              href={`/docente/horario/${section.id}?editar=1`}
              className="inline-flex min-h-[44px] items-center self-start"
            >
              Continuar el borrador
            </TextLink>
          ) : (
            <StartDraftForm sectionId={section.id} first={!t} />
          )
        ) : null}
      </StaffPageHead>
      {t ? (
        <>
          <WeekGrid t={t} now={nowMark(t.periods, now)} caption={`Horario de ${name}`} />
          {t.example ? <Record>Ejemplo: horario ficticio</Record> : null}
        </>
      ) : section.edits ? null : (
        <EmptyState title="Sin horario publicado.">
          Coordinación lo prepara y lo publica una sola vez para todos.
        </EmptyState>
      )}
    </main>
  );
}
