import type { ReactNode } from "react";
import Link from "next/link";

import { StageIcon } from "@/components/stage";
import { EmptyState } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { isDemo } from "@/lib/env";
import { formatLongDate, formatSection, formatShortDate, formatTime } from "@/lib/format";
import { loadCaptureScreen } from "@/lib/capture/screen";
import { requestClock } from "@/lib/request-clock";

import { CaptureScreen } from "./CaptureScreen";
import { ClosedState } from "./ClosedState";

export const metadata = { title: "Captura" };

/**
 * V07 · Teacher capture (E2-01…E2-06, E2-09). Phone first, night, one hand, thirty seconds.
 * Server component: reads the section under the teacher's rights; the recording, photo and
 * offline queue live in the CaptureScreen client component.
 *
 * Capture is a contained mode, not a page-wide skin: the night is one room (`CaptureRoom`)
 * under the host's own bar and navigation, which never change colour. The room has a door
 * in (the home's capture panel, the navigation) and a door out («Salir de la captura»), and
 * its threshold carries the section and the day.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string | string[]; estudiante?: string | string[] }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const params = await searchParams;
  const sectionParam = typeof params.seccion === "string" ? params.seccion : undefined;
  const now = (await requestClock()).now();
  const studentParam = typeof params.estudiante === "string" ? params.estudiante : undefined;
  const data = await loadCaptureScreen(actor, now, sectionParam, studentParam);
  // Preselect only a student of this section who is not marked absent.
  const preselect = data.students.find((s) => s.id === studentParam && s.state !== "ausente");

  if (!data.section) {
    return (
      <CaptureRoom bar={null}>
        <EmptyState page tone="night" title="No tiene secciones asignadas.">
          Cuando la oficina le asigne una sección, sus estudiantes aparecerán aquí.
        </EmptyState>
      </CaptureRoom>
    );
  }

  // V07: the section and the day sit on the room's threshold, beside the door out.
  const bar = (
    <p
      data-capture-bar
      className="m-0 font-mono text-11 font-medium tracking-[0.1em] text-on-night-muted uppercase"
    >
      {formatSection(data.section.name)}
      {/* Under 360 px the bar holds only the section; the close day stays in the footer. */}
      <span className="max-[359px]:sr-only">&nbsp;· {formatShortDate(now)}</span>
    </p>
  );
  if (data.week.kind !== "open" || data.sectionOff) {
    return (
      <CaptureRoom bar={bar} stage={STAGE_ATTR[data.section.stage]}>
        <ClosedState
          reason={data.sectionOff || data.week.kind === "open" ? "sin_clases" : data.week.kind}
          sectionName={formatSection(data.section.name)}
          next={data.week.nextStartsOn ? formatLongDate(data.week.nextStartsOn) : null}
        />
      </CaptureRoom>
    );
  }

  return (
    <CaptureRoom bar={bar} stage={STAGE_ATTR[data.section.stage]}>
      <CaptureScreen
        staffId={actor.id}
        closesLabel={`Cierre: ${formatShortDate(data.week.closesAt!).split(/\s/)[0]!.toLowerCase()} ${formatTime(data.week.closesAt!)}`}
        section={data.section}
        sections={data.sections}
        students={data.students}
        initialStudentId={preselect?.id ?? null}
        counts={data.counts}
        serverNow={now.toISOString()}
        demo={isDemo()}
      />
    </CaptureRoom>
  );
}

/**
 * The night room. On a phone it runs edge to edge between the host bar and the bottom
 * navigation; from 600 px it is a 640 px column on the host's ground, so the night reads as
 * a place the teacher walks into, and the host around it stays as it is.
 */
function CaptureRoom({
  bar,
  stage,
  children,
}: {
  bar: ReactNode;
  stage?: string;
  children: ReactNode;
}) {
  return (
    <main
      data-capture-screen
      data-stage={stage}
      className="flex flex-col tablet:px-6 tablet:pt-6 tablet:pb-12 lg:px-12"
    >
      <div
        data-capture-room
        className="mx-auto flex w-full max-w-[640px] flex-col bg-night text-on-night max-tablet:min-h-[calc(100dvh-116px-env(safe-area-inset-bottom))] tablet:min-h-[720px] tablet:rounded-panel [&_:focus-visible]:outline-on-night"
      >
        <div
          data-capture-door
          className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-4 border-b border-night-soft pr-3 pl-6"
        >
          <div className="flex min-w-0 items-center gap-3">
            <StageIcon name="captura" stage="host" size={20} />
            {bar ?? (
              <p className="m-0 font-mono text-11 font-medium tracking-[0.1em] text-on-night-muted uppercase">
                Captura
              </p>
            )}
          </div>
          <Link
            href="/docente"
            data-capture-exit
            className="flex min-h-[48px] items-center px-3 text-14 font-medium text-on-night underline-offset-4 hover:underline"
          >
            Salir de la captura
          </Link>
        </div>
        {children}
      </div>
    </main>
  );
}
