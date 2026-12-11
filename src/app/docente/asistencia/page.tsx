import { StaffPageHead } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { SectionSwitch, switchSections } from "@/components/docente/SectionSwitch";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EmptyState, Record, cn } from "@/components/ui";
import { ATTENDANCE_LABEL, loadSectionDay, mySections } from "@/lib/academics/attendance";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import {
  formatDateTime,
  formatSection,
  formatShortDate,
  formatTime,
  limaDateKey,
  numberWord,
} from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { AttendanceForm } from "./AttendanceForm";

export const metadata = { title: "Asistencia" };

/**
 * v2 §5 · today's attendance for a section the teacher works in. Everyone is present unless
 * the teacher taps an exception; one save records the whole section. On a day without
 * classes the page says so and shows no form.
 */
export default async function AttendancePage({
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
  const day = section ? await loadSectionDay(actor, section.id, today) : null;

  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="asistencia"
        eyebrow={`Asistencia · ${formatShortDate(today)}`}
        title={
          section ? `Asistencia de hoy, ${formatSection(section.name)}` : "Asistencia de hoy"
        }
        lead="Todos empiezan como presentes. Toque solo a quien llegó tarde o faltó, y guarde una vez."
        meet={{
          icon: "bienestar",
          words: "La familia lo ve en Bienestar, el mismo día",
          stage: section?.stage ?? "host",
        }}
      >
        <SectionSwitch
          sections={switchSections(sections)}
          current={section?.id ?? null}
          base="/docente/asistencia"
        />
      </StaffPageHead>

      {!section || !day ? (
        <EmptyState title="No tiene secciones asignadas.">
          Cuando coordinación le asigne una sección, podrá registrar su asistencia aquí.
        </EmptyState>
      ) : (
        <SectionFrame
          stage={section.stage}
          section={section.name}
          role={section.tutor ? "tutor" : "teacher"}
          detail={formatShortDate(today)}
          counts={
            day.kind === "clase"
              ? [
                  {
                    icon: "asistencia",
                    text: day.lastRecorded
                      ? `Registrada · ${formatTime(day.lastRecorded.at)}`
                      : "Sin registrar hoy",
                  },
                  { icon: "estudiante", text: `${day.students.length} estudiantes` },
                ]
              : undefined
          }
        >
          {day.kind !== "clase" ? (
            <EmptyState title="Hoy no hay clases.">
              {day.kind === "feriado"
                ? "Es feriado. La asistencia se registra los días de clases."
                : "La asistencia se registra de lunes a viernes, en las semanas de clases."}
            </EmptyState>
          ) : (
            <section aria-labelledby="lista" className="flex max-w-[880px] flex-col gap-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 id="lista" className="m-0 text-16 font-semibold">
                  {numberWord(day.students.length, true)} estudiantes
                </h2>
                <Record>
                  {day.lastRecorded
                    ? `Registrada · ${formatDateTime(day.lastRecorded.at)}${day.lastRecorded.by ? ` · ${day.lastRecorded.by}` : ""}`
                    : "Todavía sin registrar hoy"}
                </Record>
              </div>
              {day.lastRecorded ? (
                <p className="m-0 text-muted">
                  {exceptionsLine(day.students.map((s) => s.status))} Puede corregirla y volver a
                  guardar.
                </p>
              ) : null}
              <AttendanceForm
                sectionId={section.id}
                saved={!!day.lastRecorded}
                rows={day.students.map((s) => ({
                  id: s.studentId,
                  name: `${s.firstName} ${s.lastName}`,
                  status: s.status,
                }))}
              />
            </section>
          )}
        </SectionFrame>
      )}
    </main>
  );
}

function exceptionsLine(statuses: (keyof typeof ATTENDANCE_LABEL | null)[]): string {
  const out = statuses.filter((s) => s && s !== "presente") as (keyof typeof ATTENDANCE_LABEL)[];
  if (out.length === 0) return "Todos presentes.";
  const by = new Map<string, number>();
  for (const s of out) by.set(ATTENDANCE_LABEL[s], (by.get(ATTENDANCE_LABEL[s]) ?? 0) + 1);
  return `${[...by].map(([label, n]) => `${label}: ${n}`).join(" · ")}.`;
}
