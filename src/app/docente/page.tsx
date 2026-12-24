import { ModuleGrid } from "@/components/shell/ModuleGrid";
import { staffNav } from "@/components/shell/staff-nav";
import { JobPanel, StaffPageHead, WorkState } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { UnitsNow } from "@/components/silabos/UnitsNow";
import { SectionSwitch } from "@/components/docente/SectionSwitch";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { ButtonLink, EmptyState, cn } from "@/components/ui";
import { WeekRail, railEvent, type RailEvent } from "@/components/vivo";
import { staffTitle } from "@/lib/brand";
import { AREA_ROLES, homeFor, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, formatLongDate, formatTime, limaDateKey, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { loadWeekHome } from "@/lib/review/week-home";
import { headline, planWeek, splitWork, type WorkItem } from "@/lib/review/week-plan";

import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: staffTitle("La semana") };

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
  mensajes: "mensaje caso",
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
  // Psychology has its own home (/bienestar).
  if (actor.role === "psychology") redirect(homeFor(actor));
  const asked = (await searchParams).seccion;
  const now = (await requestClock()).now();
  const data = await loadWeekHome(actor, {
    sectionId: typeof asked === "string" ? asked : null,
    now,
  });
  const items = planWeek(data);
  const { active, rest } = splitWork(items);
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
    // No section (coordination without one): what families and colleagues ask.
    return (
      <main className={MAIN}>
        <StaffPageHead
          icon="semana"
          eyebrow={eyebrow}
          title={headline(items)}
          lead="No tiene una sección a su cargo. Aquí ve lo que le espera de las familias y del equipo."
        >
          <FirstAction item={active[0]} />
        </StaffPageHead>
        <ul
          className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6"
          data-week-work
        >
          {items.map((it) => (
            <WorkRow key={it.key} item={it} />
          ))}
        </ul>
        <ModuleGrid items={staffNav(actor.role).slice(1)} />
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
      <div className="fp-v-split">
        <StaffPageHead
          icon="semana"
          eyebrow={eyebrow}
          title={headline(items)}
          titleClassName="tablet:text-60 lg:text-76 lg:leading-[0.95]"
          lead={
            <span className="flex flex-col gap-2">
              <span className="fp-v-status text-night" data-week-status>
                {weekStatus(data.week, now)}
              </span>
            </span>
          }
        >
          <FirstAction item={active[0]} />
          <SectionSwitch sections={data.sections} current={section.id} base="/docente" />
        </StaffPageHead>
        <WeekRail
          // The agenda under the days repeats the status line above: a phone needs the tiles.
          className="max-tablet:[&_.fp-v-agenda]:hidden"
          today={data.today}
          nowAt={now.toISOString()}
          nowLabel={formatTime(now)}
          events={railEvents(data)}
          label={`La semana ${data.week.number}`}
        />
      </div>

      <SectionFrame
        stage={section.stage}
        section={section.name}
        role={section.role}
        detail={`Semana ${data.week.number}`}
        counts={counts}
        bodyClassName="gap-6"
      >
        <section aria-labelledby="trabajo" className="flex flex-col gap-6" data-week-work>
          <h2 id="trabajo" className="sr-only">
            El trabajo de la semana, lo más urgente primero
          </h2>
          {active.length ? (
            <ul className="fp-work">
              {active.map((it, i) => (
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
                  progress={it.progress}
                  people={it.people}
                  lead={i === 0}
                  index={i}
                />
              ))}
            </ul>
          ) : null}
          <ModuleGrid items={staffNav(actor.role).slice(1)} />
          <UnitsNow actor={actor} sectionId={section.id} now={now} />
          {rest.length ? (
            <div className="flex flex-col gap-2" data-rest>
              <h2 className="m-0 text-16 font-semibold">
                {active.length ? "También esta semana" : "Esta semana"}
              </h2>
              <ul className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6">
                {rest.map((it) => (
                  <WorkRow key={it.key} item={it} />
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </SectionFrame>
    </main>
  );
}

/** The first job as the page's one primary action. */
function FirstAction({ item }: { item: WorkItem | undefined }) {
  if (!item) return null;
  return (
    <ButtonLink href={item.href} className="self-start tablet:w-auto" data-first-action={item.key}>
      {item.action}
    </ButtonLink>
  );
}

/** A job in one line: its name, what it says and its state. */
function WorkRow({ item }: { item: WorkItem }) {
  return (
    <li
      data-job={item.key}
      data-live-kinds={JOB_LIVE[item.key]}
      className="border-t border-line first:border-0"
    >
      <Link
        href={item.href}
        prefetch={false}
        className="flex min-h-[56px] flex-wrap items-center gap-x-4 gap-y-1 py-3 text-night no-underline underline-offset-4 hover:underline"
      >
        <span className="font-semibold">{item.title}</span>
        <span className="min-w-0 flex-1 basis-[240px] text-14">{item.line}</span>
        <WorkState kind={item.state.kind}>{item.state.words}</WorkState>
      </Link>
    </li>
  );
}

type Week = NonNullable<Awaited<ReturnType<typeof loadWeekHome>>["week"]>;

/** One status line under the headline: the next fixed hour of the week, said plainly. */
function weekStatus(week: Week, now: Date): string {
  if (week.isHoliday) return "Esta semana no hay Momentos.";
  const closes = new Date(week.captureClosesAt);
  const sends = new Date(week.sendAt);
  const end = (t: string) => (t.endsWith(".") ? t : `${t}.`);
  if (week.captureOpen && closes > now)
    return end(`La captura cierra el ${formatLongDate(closes)}, ${formatTime(closes)}`);
  if (!week.pastSend)
    return end(`Los Momentos salen el ${formatLongDate(sends)}, ${formatTime(sends)}`);
  return "Los Momentos de esta semana ya salieron.";
}

/**
 * The week rail's timed things: the hours the app itself fixes (capture closes, Momentos
 * leave) and the section's next registered date when it falls in this week. Nothing else.
 */
function railEvents(data: Awaited<ReturnType<typeof loadWeekHome>>): RailEvent[] {
  const w = data.week;
  if (!w || w.isHoliday) return [];
  const out: RailEvent[] = [];
  const day = (iso: string) => limaDateKey(new Date(iso));
  const short = (iso: string) => {
    const wd = formatLongDate(new Date(iso)).split(" ")[0]!.slice(0, 3);
    return `${wd[0]!.toUpperCase()}${wd.slice(1)} · ${formatTime(new Date(iso))}`;
  };
  out.push({
    day: day(w.captureClosesAt),
    at: w.captureClosesAt,
    when: short(w.captureClosesAt),
    text: "Cierra la captura de la semana",
  });
  out.push({
    day: day(w.sendAt),
    at: w.sendAt,
    when: short(w.sendAt),
    text: "Salen los Momentos aprobados a las familias",
  });
  const n = data.next;
  if (n && n.date >= data.today && n.date <= addDaysKey(data.today, 6)) {
    out.push(railEvent(n.date, n.time, n.title));
  }
  return out;
}

function addDaysKey(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
