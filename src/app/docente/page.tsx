import { JobPanel, StaffPageHead, WorkState } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { SectionSwitch } from "@/components/docente/SectionSwitch";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { StageIcon } from "@/components/stage/icons/StageIcon";
import { EmptyState, cn } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { loadWeekHome } from "@/lib/review/week-home";
import { headline, planWeek } from "@/lib/review/week-plan";

import Link from "next/link";

export const metadata = { title: "La semana" };

/**
 * The change kinds the live demo (v2 §6) marks on each job's panel: the records its live
 * line is read from. Keys are week-plan.ts `WeekItem.key`.
 */
const JOB_LIVE: Record<string, string> = {
  asistencia: "asistencia",
  captura: "ventana_estado",
  controles: "ventana_estado",
  revision: "ventana_estado ventana_aprobada ventana_entregada",
  respuestas: "respuesta conversacion",
  aprendizajes: "evidencia resultado",
  avisos: "evento",
  telar: "ventana_entregada",
  ascend: "ascend",
};

const MAIN = cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER);

/**
 * The teacher's home (DESIGN_GUIDE «Portal docente», «La semana»): the week's work as panels,
 * in the order the week happens and sorted by what is most urgent now (the demo clock moves
 * it): today's attendance, a moment to capture, the drafts and their three checks, Friday's
 * review, the families' replies, evidence and results, dates and notices, the telar. Each
 * panel says one live line from real rows, its state, and where the family meets it. The
 * section's stage frames the panels; a teacher with two sections changes world by section.
 */
export default async function TeacherHome({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string | string[] }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const asked = (await searchParams).seccion;
  const now = (await requestClock()).now();
  const data = await loadWeekHome(actor, {
    sectionId: typeof asked === "string" ? asked : null,
    now,
  });
  const items = planWeek(data);
  const section = data.section;
  const eyebrow = `${data.week ? `Semana ${data.week.number} · ` : ""}${formatDateTime(now)}`;

  if (!data.week) {
    return (
      <main className={MAIN}>
        <EmptyState page title="Todavía no hay una semana abierta.">
          Cuando empiece la primera semana del año, verá aquí el trabajo de su semana.
        </EmptyState>
      </main>
    );
  }

  if (!section) {
    // No section (psychology, coordination without one): the families' replies only.
    const replies = items.find((i) => i.key === "respuestas")!;
    return (
      <main className={MAIN}>
        <StaffPageHead
          icon="semana"
          eyebrow={eyebrow}
          title={headline(items)}
          lead="No tiene una sección a su cargo. Aquí ve lo que le espera de las familias."
        />
        <Link
          href={replies.href}
          data-live-kinds="respuesta conversacion"
          className="flex min-h-[160px] max-w-[560px] flex-col gap-3 rounded-sm bg-paper p-6 text-night no-underline transition-state hover:bg-line"
        >
          <span className="flex items-start justify-between gap-4">
            <StageIcon name="respuestas" stage="host" size={24} />
            <WorkState kind={replies.state.kind}>{replies.state.words}</WorkState>
          </span>
          <span className="text-16 font-semibold underline-offset-4">{replies.title}</span>
          <span className="font-voice text-24 leading-[1.2] font-semibold">{replies.line}</span>
        </Link>
      </main>
    );
  }

  const s = data.states;
  const withMoment = s ? data.enrolled - s.sin_momento : 0;
  const counts = [
    s
      ? {
          icon: "borrador" as const,
          text: `${withMoment} de ${data.enrolled} con momento`,
        }
      : null,
    s && section.role !== "teacher"
      ? {
          icon: "revision" as const,
          text: `${s.aprobado} ${s.aprobado === 1 ? "aprobado" : "aprobados"}`,
        }
      : null,
    {
      icon: "respuestas" as const,
      text:
        data.replies.waiting === 0
          ? "Respuestas al día"
          : `${numberWord(data.replies.waiting, true)} sin leer`,
    },
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  return (
    <main className={MAIN}>
      <StaffPageHead
        icon="semana"
        eyebrow={eyebrow}
        title={headline(items)}
        lead="Su semana en el orden en que pasa, lo más urgente primero. Cada panel dice dónde lo ve la familia."
      >
        <SectionSwitch sections={data.sections} current={section.id} base="/docente" />
      </StaffPageHead>

      <SectionFrame
        stage={section.stage}
        section={section.name}
        role={section.role}
        detail={`Semana ${data.week.number}`}
        counts={counts}
        bodyClassName="gap-6"
      >
        <section aria-labelledby="trabajo" className="flex flex-col gap-4">
          <h2 id="trabajo" className="sr-only">
            El trabajo de la semana, lo más urgente primero
          </h2>
          <ul className="fp-work" data-week-work>
            {items.map((it, i) => (
              <JobPanel
                key={it.key}
                dataKey={it.key}
                liveKinds={JOB_LIVE[it.key]}
                stage={section.stage}
                icon={it.icon}
                title={it.title}
                line={it.line}
                state={it.state}
                href={it.href}
                meet={it.meet}
                lead={i === 0}
                index={i}
              />
            ))}
          </ul>
        </section>
      </SectionFrame>
    </main>
  );
}
