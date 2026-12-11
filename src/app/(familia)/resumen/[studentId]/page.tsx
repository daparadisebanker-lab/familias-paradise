import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { Agenda } from "@/components/calendar/Agenda";
import { NextMomento } from "@/components/calendar/NextMomento";
import { SpaceFrame, SpaceSection } from "@/components/espacios";
import { PrintButton } from "@/components/espacios/PrintButton";
import { HostIsland } from "@/components/stage";
import { Record } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { QuestionTally } from "@/components/viz/QuestionTally";
import { attendanceSentences } from "@/lib/academics/figures";
import { BIMESTER_CALENDAR, BIMESTER_ROMAN, bimesterName } from "@/lib/academics/bimesters";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { PDP_LABEL } from "@/lib/domain/enums";
import { loadSpaceChildren } from "@/lib/family/spaces";
import { dayMonth } from "@/lib/family/spaces/comunicacion";
import {
  loadBimesterSummary,
  parseBimester,
  SUMMARY_SCALE_LABEL,
} from "@/lib/family/spaces/resumen";
import { formatDateTime, formatSection, formatShortDate, numberWord } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Resumen del bimestre" };

/**
 * Resumen del bimestre (owner's brief §3): a summary of records, each with its date and
 * source, never an invented narrative. The Momentos delivered and their four questions,
 * attendance in words, each subject's evidence and bimester result (on the example scale,
 * labelled as such), and the next dates of the calendar. Printable: the print styles keep
 * the record and drop the actions and the navigation.
 */
export default async function ResumenRoute({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ bimestre?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const asked = parseBimester((await searchParams).bimestre);
  const now = (await requestClock()).now();
  const [s, siblings] = await Promise.all([
    loadBimesterSummary(actor, id.data, now, asked),
    loadSpaceChildren(actor),
  ]);
  if (!s) notFound();
  const { child } = s;
  const name = child.firstName;
  const bim = bimesterName(s.bimester);
  const [first, last] = BIMESTER_CALENDAR.weeks[s.bimester - 1]!;
  const evidence = s.subjects.reduce((a, x) => a + x.evidence, 0);
  const results = s.subjects.filter((x) => x.result).length;
  const attended = s.attendance.presente + s.attendance.tardanza;
  const anyAttendance =
    attended + s.attendance.falta + s.attendance.falta_justificada + s.attendance.sin_registro > 0;
  const base = `/resumen/${child.id}`;

  return (
    <SpaceFrame
      world
      space="resumen"
      child={child}
      siblings={siblings}
      hrefFor={(sid) => `/resumen/${sid}`}
      eyebrow={`Resumen del bimestre · ${formatSection(child.sectionName)}`}
      title={`El ${bim} de ${name}`}
      lede={
        <p className="m-0">
          Lo que el colegio registró de {name} {s.inCourse ? "en lo que va del" : "en el"} {bim}:
          cada dato con su fecha y quién lo registró. No hay promedios ni comparaciones.
        </p>
      }
      records={[
        `Semanas ${first} a ${last}${s.from && s.to ? ` · del ${dayMonth(s.from)} al ${dayMonth(s.to)}` : ""}`,
        BIMESTER_CALENDAR.label,
        SUMMARY_SCALE_LABEL,
        ...(s.lastRecordedAt ? [`Último registro · ${formatDateTime(s.lastRecordedAt)}`] : []),
        "Datos de ejemplo: estudiantes y registros ficticios",
      ]}
      bar={`${child.schoolYear} · ${formatSection(child.sectionName)}`}
      live={["asistencia", "evidencia", "resultado", "evento", "ventana_entregada"]}
      offsetMs={clockOffsetMs(now)}
    >
      {/* The page's tools: a neutral island on the world's ground (host ink and ground). */}
      <HostIsland
        className="flex flex-col gap-6 rounded-block p-3 tablet:flex-row tablet:items-center tablet:justify-between"
        data-print="hide"
      >
        {s.available.length > 1 ? (
          <nav aria-label="Bimestre" className="flex flex-wrap gap-1">
            {s.available.map((b) => (
              <Link
                key={b}
                href={`${base}?bimestre=${b}`}
                prefetch={false}
                aria-current={b === s.bimester ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-pill px-4 font-mono text-12 font-medium tracking-[0.06em] no-underline transition-state",
                  b === s.bimester ? "bg-night text-on-night" : "bg-paper text-night hover:bg-line",
                )}
              >
                {BIMESTER_ROMAN[b]} bimestre
              </Link>
            ))}
          </nav>
        ) : (
          <span />
        )}
        <PrintButton />
      </HostIsland>

      <SpaceSection
        id="momentos"
        icon={{ name: "momento", stage: child.stage }}
        title="Momentos"
        lede={<p className="m-0">Los que llegaron a casa, y de qué pregunta hablaron.</p>}
      >
        <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
          {s.momentos.length === 0
            ? `Todavía no llegan Momentos de ${name} en el ${bim}.`
            : `${numberWord(s.momentos.length, true, "m")} ${s.momentos.length === 1 ? "Momento entregado" : "Momentos entregados"}.`}
        </p>
        {s.momentos.length ? (
          <>
            <QuestionTally counts={s.questions} label={`Momentos del ${bim} por pregunta`} />
            <ul className="m-0 flex list-none flex-col p-0" data-summary-momentos>
              {s.momentos.map((m) => (
                <li key={m.id} className="border-t border-line">
                  <Link
                    href={`/ventana/${m.id}`}
                    prefetch={false}
                    className="group flex min-h-[44px] flex-col gap-1 py-3 no-underline"
                  >
                    <Record>
                      {m.label}
                      {m.pdp ? ` · ${PDP_LABEL[m.pdp]}` : ""}
                    </Record>
                    <span className="font-voice text-20 leading-[1.3] font-semibold underline decoration-line decoration-1 underline-offset-[5px] group-hover:decoration-current">
                      {m.moment}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <Record>Fuente: Momentos entregados a la familia</Record>
      </SpaceSection>

      <SpaceSection
        id="asistencia"
        icon={{ name: "asistencia", stage: child.stage }}
        title="Asistencia"
        lede={
          <p className="m-0">
            En palabras, sin porcentajes
            {s.attendanceUntil ? `, hasta el ${dayMonth(s.attendanceUntil)}` : ""}.
          </p>
        }
      >
        <div className="flex flex-col gap-2">
          {(anyAttendance
            ? attendanceSentences(s.attendance)
            : [`Todavía no hay asistencia registrada en el ${bim}.`]
          ).map((line) => (
            <p key={line} className="m-0 font-voice text-24 leading-[1.2] font-semibold">
              {line}
            </p>
          ))}
        </div>
        <Record>Fuente: registro de asistencia de la sección</Record>
        <Link
          href={`/bienestar/${child.id}`}
          prefetch={false}
          data-print="hide"
          className="inline-flex min-h-[44px] items-center self-start font-medium underline underline-offset-4 transition-state hover:text-stage-deep"
        >
          Ver la asistencia día por día en Bienestar
        </Link>
      </SpaceSection>

      <SpaceSection
        id="cursos"
        icon={{ name: "evidencia", stage: child.stage }}
        title="Por curso"
        lede={
          <p className="m-0">
            {numberWord(evidence, true)}{" "}
            {evidence === 1 ? "evidencia registrada" : "evidencias registradas"} por sus docentes
            {results === 0
              ? s.inCourse
                ? "; los resultados llegan al cerrar el bimestre."
                : "; sin resultados registrados."
              : `, y ${numberWord(results)} ${results === 1 ? "resultado" : "resultados"} del bimestre.`}
          </p>
        }
      >
        <ul className="m-0 flex list-none flex-col p-0" data-summary-subjects>
          {s.subjects.map((x) => (
            <li
              key={x.id}
              className="grid grid-cols-1 gap-2 border-t border-line py-4 tablet:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] tablet:gap-6"
            >
              <div className="flex flex-col gap-1">
                <p className="m-0 font-semibold">{x.name}</p>
                <Record>
                  {x.evidence === 0
                    ? "Sin evidencias todavía"
                    : `${numberWord(x.evidence, true)} ${x.evidence === 1 ? "evidencia" : "evidencias"}${x.lastEvidence ? ` · última ${formatShortDate(x.lastEvidence)}` : ""}`}
                </Record>
              </div>
              <div className="flex flex-col gap-1">
                {x.result ? (
                  <>
                    <p className="m-0 font-voice text-24 leading-[1.2] font-semibold">
                      {x.result.name}
                    </p>
                    <Record>
                      Resultado del bimestre · {formatShortDate(x.result.recordedAt)}
                      {x.result.recordedBy ? ` · ${x.result.recordedBy}` : ""}
                    </Record>
                  </>
                ) : (
                  <p className="m-0 text-muted">
                    {s.inCourse
                      ? "El resultado llega al cerrar el bimestre."
                      : "Sin resultado registrado."}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
        <Record>{SUMMARY_SCALE_LABEL}</Record>
        <Link
          href={`/aprendizajes/${child.id}`}
          prefetch={false}
          data-print="hide"
          className="inline-flex min-h-[44px] items-center self-start font-medium underline underline-offset-4 transition-state hover:text-stage-deep"
        >
          Ver lo que ya puede hacer, curso por curso
        </Link>
      </SpaceSection>

      <SpaceSection
        id="fechas"
        icon={{ name: "calendario", stage: child.stage }}
        title="Próximas fechas"
        lede={<p className="m-0">Del calendario de la familia, para la sección de {name}.</p>}
      >
        {s.nextMomento ? <NextMomento at={s.nextMomento} now={now} headingLevel={3} /> : null}
        <Agenda
          events={s.next}
          audience="familia"
          now={now}
          limit={5}
          heading="Lo que viene"
          headingLevel={3}
          empty={<p className="m-0 text-muted">No hay fechas registradas todavía.</p>}
        />
      </SpaceSection>
    </SpaceFrame>
  );
}
