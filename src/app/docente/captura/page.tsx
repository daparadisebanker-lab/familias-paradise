import { EmptyState } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { isDemo } from "@/lib/env";
import { formatLongDate, formatShortDate, formatTime } from "@/lib/format";
import { loadCaptureScreen } from "@/lib/capture/screen";
import { requestClock } from "@/lib/request-clock";

import { CaptureScreen } from "./CaptureScreen";
import { ClosedState } from "./ClosedState";
import { NIGHT_THEME_CSS } from "./theme";

export const metadata = { title: "Captura" };

/**
 * V07 · Teacher capture (E2-01…E2-06, E2-09). Phone first, night theme, one hand, thirty
 * seconds. Server component: reads the section under the teacher's rights; the recording,
 * photo and offline queue live in the CaptureScreen client component.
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

  const theme = (
    <style href="fp-capture-night" precedence="default">
      {NIGHT_THEME_CSS}
    </style>
  );

  if (!data.section) {
    return (
      <main data-capture-screen className="text-on-night">
        {theme}
        <EmptyState title="No tiene secciones asignadas.">
          <span className="text-on-night-muted">
            Cuando la oficina le asigne una sección, sus estudiantes aparecerán aquí.
          </span>
        </EmptyState>
      </main>
    );
  }

  const header = `${data.section.name} · ${formatShortDate(now)}`;
  if (data.week.kind !== "open" || data.sectionOff) {
    return (
      <main data-capture-screen data-stage={STAGE_ATTR[data.section.stage]}>
        {theme}
        <ClosedState
          header={header}
          reason={data.sectionOff || data.week.kind === "open" ? "sin_clases" : data.week.kind}
          sectionName={data.section.name}
          next={data.week.nextStartsOn ? formatLongDate(data.week.nextStartsOn) : null}
        />
      </main>
    );
  }

  return (
    <main data-capture-screen data-stage={STAGE_ATTR[data.section.stage]}>
      {theme}
      <CaptureScreen
        staffId={actor.id}
        header={header}
        closesLabel={`Cierre: ${formatShortDate(data.week.closesAt!).split(" ")[0]!.toLowerCase()} ${formatTime(data.week.closesAt!)}`}
        section={data.section}
        sections={data.sections}
        students={data.students}
        initialStudentId={preselect?.id ?? null}
        counts={data.counts}
        serverNow={now.toISOString()}
        demo={isDemo()}
      />
    </main>
  );
}
