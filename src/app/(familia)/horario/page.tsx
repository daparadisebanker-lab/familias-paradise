import Link from "next/link";
import { notFound } from "next/navigation";

import { ChildSwitch } from "@/components/espacios/SpaceNav";
import { nowMark } from "@/components/horario/now";
import { WeekGrid } from "@/components/horario/WeekGrid";
import { BackArrow, EmptyState, Eyebrow, Page, Record } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { loadSpaceChildren } from "@/lib/family/spaces";
import { formatLongDate, formatSection } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { loadTimetable } from "@/lib/timetable/store";

export const metadata = { title: "Horario" };

/** SW-07 · a child's week as the coordinator published it: the same one the teachers read. */
export default async function FamilyTimetableRoute({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const now = (await requestClock()).now();
  const children = await loadSpaceChildren(actor);
  const hijo = (await searchParams).hijo;
  const child = children.find((c) => c.id === hijo) ?? children[0];
  if (!child) notFound();
  const t = await loadTimetable(actor, child.sectionId, now);
  return (
    <Page stage={STAGE_ATTR[child.stage]} width="page">
      <header className="flex h-[56px] items-center">
        <Link
          href="/"
          prefetch={false}
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline hover:underline"
        >
          <BackArrow />
          Inicio
        </Link>
      </header>
      <main
        className="flex flex-1 flex-col gap-8 pt-6 pb-16 lg:gap-12 lg:pt-12"
        data-live-kinds="horario"
      >
        <div className="flex flex-col gap-4">
          <Eyebrow>Horario · {formatSection(child.sectionName)}</Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-60">
            La semana de {child.firstName}
          </h1>
          {t ? (
            <Record>
              Rige desde el {formatLongDate(new Date(`${t.startsOn}T12:00:00-05:00`))}
              {t.example ? " · Ejemplo: horario ficticio" : ""}
            </Record>
          ) : null}
          <ChildSwitch
            items={children}
            selectedId={child.id}
            hrefFor={(id) => `/horario?hijo=${id}`}
            label="Ver el horario de"
          />
        </div>
        {t ? (
          <WeekGrid
            t={t}
            now={nowMark(t.periods, now)}
            caption={`Horario de ${child.firstName}, ${formatSection(child.sectionName)}`}
          />
        ) : (
          <EmptyState title="Todavía no hay un horario publicado.">
            Aparecerá aquí cuando el colegio lo publique para {formatSection(child.sectionName)}.
          </EmptyState>
        )}
      </main>
    </Page>
  );
}
