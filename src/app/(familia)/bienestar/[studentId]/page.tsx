import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AttendanceSection } from "@/components/academico/AttendanceSection";
import { SpaceFrame, SpaceSection } from "@/components/espacios";
import { ReachBlock } from "@/components/espacios/Reach";
import { Record } from "@/components/ui";
import { isMonth } from "@/lib/academics/school-days";
import { bimesterName } from "@/lib/academics/bimesters";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { PDP_LABEL } from "@/lib/domain/enums";
import { tutorRoleLine, tutorWithArticle } from "@/lib/family/addressing";
import { loadSpaceChildren } from "@/lib/family/spaces";
import { loadBienestar } from "@/lib/family/spaces/bienestar";
import { formatSection, numberWord } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Bienestar" };

/**
 * Bienestar (owner's brief §3): how the child is, day by day, read from records only. The
 * month's attendance (the same reading Aprendizajes links to), what this bimester's
 * Momentos say about «Ser» and «Carácter» (counts of real Momentos, each a link), and how to
 * tell the tutor something. No health data, no diagnoses, no scores.
 */
export default async function BienestarRoute({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const mes = (await searchParams).mes;
  const now = (await requestClock()).now();
  const [view, siblings] = await Promise.all([
    loadBienestar(actor, id.data, now, typeof mes === "string" && isMonth(mes) ? mes : undefined),
    loadSpaceChildren(actor),
  ]);
  if (!view) notFound();
  const { child, term, month, momentos } = view;
  const name = child.firstName;
  const tutor = tutorRoleLine(child.tutorTitle);
  const ser = momentos.filter((m) => m.question === "ser").length;
  const caracter = momentos.filter((m) => m.question === "caracter").length;
  const bim = bimesterName(term.bimester);

  return (
    <SpaceFrame
      world
      space="bienestar"
      child={child}
      siblings={siblings}
      hrefFor={(sid) => `/bienestar/${sid}`}
      eyebrow={`Bienestar · ${formatSection(child.sectionName)}`}
      title={`Cómo está ${name} cada día`}
      lede={
        <p className="m-0">
          Lo que registra el colegio, sin notas ni diagnósticos: la asistencia de cada mañana y lo
          que dicen los Momentos sobre cómo es {name} y cómo actúa.
        </p>
      }
      records={["Datos de ejemplo: estudiantes y registros ficticios"]}
      bar={`${child.schoolYear} · ${formatSection(child.sectionName)}`}
      live={["asistencia", "ventana_entregada"]}
      offsetMs={clockOffsetMs(now)}
    >
      <SpaceSection
        id="asistencia"
        icon={{ name: "asistencia", stage: child.stage }}
        liveKinds="asistencia"
        liveStudent={child.id}
        title="Asistencia"
        lede={
          <p className="m-0">
            Como la registra la sección por la mañana. Es una lectura para acompañar, no una nota.
          </p>
        }
      >
        <AttendanceSection
          data={month}
          name={name}
          hrefFor={(m) => `/bienestar/${child.id}?mes=${m}#asistencia`}
        />
      </SpaceSection>

      <SpaceSection
        id="ser-caracter"
        icon={{ name: "momento", stage: child.stage }}
        title="Ser y Carácter en los Momentos"
        lede={
          <p className="m-0">
            Los Momentos del {bim} que {tutorWithArticle(child.tutorTitle)} eligió sobre quién es{" "}
            {name} (Ser) y cómo actúa (Carácter).
          </p>
        }
      >
        <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
          {view.bimesterMomentos === 0
            ? `Todavía no llegan Momentos de ${name} en el ${bim}.`
            : momentos.length === 0
              ? `${capitalised(view.bimesterMomentos)} del ${bim}; ninguno sobre Ser ni Carácter todavía.`
              : `${capitalised(view.bimesterMomentos)} del ${bim}: ${countLine(ser, "Ser")} y ${countLine(caracter, "Carácter")}.`}
        </p>
        {momentos.length ? (
          <ul className="m-0 flex list-none flex-col p-0" data-bienestar-momentos>
            {momentos.map((m) => (
              <li key={m.id} className="border-t border-line">
                <Link
                  href={`/ventana/${m.id}`}
                  prefetch={false}
                  className="group flex min-h-[44px] flex-col gap-1 py-4 no-underline"
                >
                  <Record>
                    {PDP_LABEL[m.question]} · {m.label}
                  </Record>
                  <span className="font-voice text-24 leading-[1.2] font-medium underline decoration-line decoration-1 underline-offset-[6px] transition-state group-hover:decoration-current">
                    {m.moment}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <Record>Fuente: Momentos entregados · {bim} · Bimestres de ejemplo</Record>
      </SpaceSection>

      <ReachBlock
        bleed={false}
        eyebrow="Si algo cambia en casa"
        title={`¿Hay algo que ${tutor} deba saber?`}
        action={
          view.latestMomentoId
            ? {
                href: `/ventana/${view.latestMomentoId}/responder`,
                label: `Escribirle a ${tutor}`,
              }
            : null
        }
      >
        <p className="m-0">
          Un cambio en la rutina, una preocupación, algo que le alegró. Su respuesta al Momento le
          llega a {tutor}, y solo la leen ustedes y el colegio. Si es urgente, escríbanos o
          llámenos.
        </p>
      </ReachBlock>
    </SpaceFrame>
  );
}

function capitalised(n: number): string {
  return `${numberWord(n, true, "m")} ${n === 1 ? "Momento" : "Momentos"}`;
}

function countLine(n: number, label: string): string {
  return n === 0 ? `ninguno sobre ${label}` : `${n === 1 ? "uno" : numberWord(n)} sobre ${label}`;
}
