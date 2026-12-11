import { notFound } from "next/navigation";
import { z } from "zod";

import { SpaceFrame, SpaceSection } from "@/components/espacios";
import { Eyebrow, Record } from "@/components/ui";
import { Figure } from "@/components/viz";
import { Knot } from "@/components/viz/marks";
import { GoalPath, GoalWeeks } from "@/components/viz/estudiante/GoalPath";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { PDP_LABEL } from "@/lib/domain/enums";
import { loadSpaceChildren } from "@/lib/family/spaces";
import { loadFamilyMapa } from "@/lib/family/spaces/mapa";
import { formatSection, formatShortDate, numberWord } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";
import { pathRuns, pathWeeks } from "@/lib/student/figures";
import { PDP_PROMPT } from "@/lib/student/goals";

export const metadata = { title: "Mapa Personal" };

/**
 * Mapa Personal («Mi camino» in Early Years) for the family (owner's brief §3): only the
 * goals the student chose to share, each as a solid path across the school weeks with a knot
 * where a delivered Momento spoke of it. A private goal is not shown, not counted and not
 * hinted at: row-level security keeps it from this page and the loader names the rule
 * again. The family never sees a dashed line (that is the student's own private goal).
 */
export default async function MapaRoute({ params }: { params: Promise<{ studentId: string }> }) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const now = (await requestClock()).now();
  const [mapa, siblings] = await Promise.all([
    loadFamilyMapa(actor, id.data, now),
    loadSpaceChildren(actor),
  ]);
  if (!mapa) notFound();
  const { child, goals } = mapa;
  const name = child.firstName;
  const columns = pathWeeks(mapa.weeks, mapa.today);
  const runs = pathRuns(columns);
  const n = goals.length;

  return (
    <SpaceFrame
      world
      space="mapa"
      child={child}
      siblings={siblings}
      hrefFor={(sid) => `/mapa/${sid}`}
      eyebrow={`${mapa.name} · ${formatSection(child.sectionName)}`}
      title={n === 0 ? `Las metas de ${name}` : `Lo que ${name} comparte con ustedes`}
      lede={
        <p className="m-0">
          {name} escribe sus metas con su tutoría y decide cuáles ve su familia. Aquí están solo las
          que eligió compartir; puede cambiarlo cuando quiera.
        </p>
      }
      records={[
        `Metas que ${name} comparte · al ${formatShortDate(now)}`,
        "Datos de ejemplo: estudiantes y registros ficticios",
      ]}
      bar={`${child.schoolYear} · ${formatSection(child.sectionName)}`}
      live={["ventana_entregada"]}
      offsetMs={clockOffsetMs(now)}
    >
      {n === 0 ? (
        <SpaceSection
          id="metas"
          icon={{ name: "mapa", stage: child.stage }}
          title="Todavía no comparte metas"
        >
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
            {name} todavía no comparte metas con ustedes.
          </p>
          <p className="m-0 max-w-[56ch] text-muted">
            Es una decisión de {name}. Si quieren saber más, pueden preguntarle en casa en qué se
            está volviendo bueno o qué le gustaría lograr este año.
          </p>
        </SpaceSection>
      ) : (
        <SpaceSection
          id="metas"
          icon={{ name: "mapa", stage: child.stage }}
          title={`${capital(n)} ${n === 1 ? "meta compartida" : "metas compartidas"}`}
          lede={
            <p className="m-0">
              Cada meta es un camino por las semanas del año. Cada marca es una semana en que un
              Momento de {name} habló de esa meta. No mide su avance.
            </p>
          }
        >
          <Figure
            eyebrow={mapa.name}
            caption={`${capital(n)} ${n === 1 ? "meta" : "metas"} que ${name} comparte con su familia, con los Momentos que hablaron de cada una.`}
            source={`Metas que ${name} comparte · al ${formatShortDate(now)}`}
            surface="paper"
          >
            <div className="flex flex-col gap-8">
              <FamilyGoalLegend today={mapa.today !== null} />
              <ul className="m-0 flex list-none flex-col gap-12 p-0" data-family-goals>
                {goals.map((g) => (
                  <li
                    key={g.id}
                    data-question={g.question}
                    className="flex min-w-0 flex-col gap-4 border-t border-night pt-4"
                  >
                    <div className="flex flex-col gap-2">
                      <Eyebrow as="h3" className="m-0">
                        {PDP_LABEL[g.question]} · {PDP_PROMPT[g.question]}
                      </Eyebrow>
                      <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
                        {g.text}
                      </p>
                    </div>
                    <GoalPath
                      weeks={columns}
                      runs={runs}
                      marked={g.momentos.map((m) => m.week)}
                      today={mapa.today}
                      shared
                    />
                    <p className="sr-only">
                      {g.momentos.length === 0
                        ? "Ningún Momento habló todavía de esta meta."
                        : `${capital(g.momentos.length)} ${g.momentos.length === 1 ? "Momento habló" : "Momentos hablaron"} de esta meta.`}
                    </p>
                    <GoalWeeks
                      marks={g.momentos.map((m) => ({
                        week: m.week,
                        weekLabel: m.label,
                        windowLabel: m.moment,
                      }))}
                      href={(week) =>
                        `/ventana/${g.momentos.find((m) => m.week === week)?.id ?? ""}`
                      }
                      goalLabel={PDP_LABEL[g.question]}
                    />
                    <Record>Avance según su tutoría: {g.progressLabel}</Record>
                  </li>
                ))}
              </ul>
            </div>
          </Figure>
        </SpaceSection>
      )}

      <SpaceSection
        id="en-casa"
        icon={{ name: "ruta", stage: child.stage }}
        title="Cómo acompañar en casa"
        lede={<p className="m-0">Sin preguntar por lo que no comparte.</p>}
      >
        <ul className="m-0 flex list-none flex-col gap-4 p-0 text-16">
          <li className="border-t border-line pt-4">
            Pregúntele por una meta que sí comparte: qué hizo esta semana para acercarse a ella.
          </li>
          <li className="border-t border-line pt-4">
            Cuando llegue un Momento que hable de una meta, léanlo juntos y respondan desde casa.
          </li>
          <li className="border-t border-line pt-4">
            Si {name} decide no compartir una meta, queda entre {name} y su tutoría. No hace falta
            preguntar por ella.
          </li>
        </ul>
      </SpaceSection>
    </SpaceFrame>
  );
}

const capital = (n: number) => numberWord(n, true);

/** The family's legend: a Momento, a shared goal (solid), today and the weeks to come. */
function FamilyGoalLegend({ today }: { today: boolean }) {
  const item =
    "flex min-h-[16px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase";
  return (
    <ul aria-label="Leyenda" className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0">
      <li className={item}>
        <span className="flex w-6 justify-center">
          <Knot />
        </span>
        Un Momento habló de la meta
      </li>
      <li className={item}>
        <span aria-hidden="true" className="block h-[2px] w-6 bg-night" />
        Meta que comparte con ustedes
      </li>
      {today ? (
        <>
          <li className={item}>
            <span className="flex w-6 justify-center">
              <span aria-hidden="true" className="block h-3 w-px bg-night" />
            </span>
            Hoy
          </li>
          <li className={item}>
            <span aria-hidden="true" className="block w-6 border-t border-dotted border-muted" />
            Por venir
          </li>
        </>
      ) : null}
    </ul>
  );
}
