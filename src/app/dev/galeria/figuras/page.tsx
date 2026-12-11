import type { ReactNode } from "react";

import { Eyebrow, Page, Panes, Record, Stack, TextLink } from "@/components/ui";
import {
  Figure,
  Legend,
  Loom,
  QuestionTally,
  SmallMultiples,
  Steps,
  Tally,
  TELA_LEGEND,
  TELAR_LEGEND,
  THREAD_LEGEND,
  WEEKS_LEGEND,
  YearThread,
  type LegendItem,
} from "@/components/viz";
import { PDP_LABEL, PDP_QUESTIONS } from "@/lib/domain/enums";
import { tallyByQuestion, type StageAttr } from "@/lib/viz";

import { AscendLegend, AscendPath } from "@/components/viz/ascend/AscendPath";
import { ascendCaption } from "@/lib/ascend/copy";

import { requireDemo } from "../../guard";
import { ASCEND_GALLERY } from "./ascend-fixtures";
import {
  ASCEND,
  BEHIND_AREAS,
  BEHIND_KINDS,
  MATEO,
  PIPELINE,
  section4bTrend,
  tela,
  telar,
  THIAGO,
  TODAY,
  VALENTINA,
  WEEKS,
  WEEKS_AT_START,
} from "./fixtures";

export const metadata = { title: "Galería de figuras" };

/** One specimen: the component's name in mono, what it is for, the figure. */
function Specimen({
  id,
  name,
  use,
  stage,
  children,
}: {
  id: string;
  name: string;
  use: string;
  stage?: StageAttr;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      data-stage={stage}
      className="flex min-w-0 flex-col gap-6 border-t border-night pt-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-mono text-11 leading-[1.5] font-medium tracking-[0.06em] uppercase">
          {name}
        </h2>
        <p className="m-0 max-w-[68ch] text-14 text-muted">{use}</p>
      </div>
      {children}
    </section>
  );
}

const ALL_MARKS: LegendItem[] = [
  ...THREAD_LEGEND,
  { mark: "lane", label: "Carril de una pregunta" },
  ...TELAR_LEGEND.slice(3),
  ...TELA_LEGEND.slice(0, 2),
  ...WEEKS_LEGEND.slice(0, 2),
];

/**
 * /dev/galeria/figuras: every figure of src/components/viz with fictional data in the states
 * the screens will meet. Living documentation for the area screens; demo mode only.
 */
export default function FigureGallery() {
  requireDemo();
  const counts = tallyByQuestion(VALENTINA.map((k) => ({ pdp: k.lane })));
  const replies = VALENTINA.filter((k) => k.reply).length;
  return (
    <Page width="page">
      <main className="flex flex-col gap-16 py-12 lg:gap-24">
        <header className="flex flex-col gap-3">
          <Eyebrow as="h1">Figuras · datos ficticios</Eyebrow>
          <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] lg:text-60">
            Un hilo, un telar, una tela.
          </p>
          <p className="m-0 max-w-[60ch] text-muted">
            Las mismas marcas a tres distancias: un estudiante, una sección, el colegio. Cada marca
            es un registro; ninguna figura califica a nadie.
          </p>
          <div className="flex flex-wrap gap-x-6">
            <TextLink href="/dev/galeria" className="flex min-h-[44px] items-center">
              Volver a la galería de componentes
            </TextLink>
          </div>
        </header>

        <Specimen
          id="marcas"
          name="Legend · las marcas"
          use="Cada marca significa lo mismo en todas las figuras. La posición y la forma cargan el sentido; el color solo dice de qué etapa se habla."
          stage="global-primary"
        >
          <Legend items={ALL_MARKS} />
        </Specimen>

        <Specimen
          id="hilo"
          name="YearThread · full · orientation auto"
          use="El hilo de un estudiante. Horizontal desde 600 px de ancho del contenedor, vertical debajo (una fila por ventana). Semana 13 de 40, feriado en la semana 4, once ventanas, cinco respuestas."
          stage="global-primary"
        >
          <Figure
            eyebrow="El hilo de Valentina"
            lead="Once viernes"
            caption="Cada ventana es un punto en la pregunta de la que habló. No es una calificación."
            legend={THREAD_LEGEND}
            source={`Ventanas entregadas a su familia · su familia respondió ${replies}`}
          >
            <YearThread
              weeks={WEEKS}
              knots={VALENTINA}
              today={TODAY}
              label="Ventanas de Valentina en 2027"
            />
          </Figure>
        </Specimen>

        <Specimen
          id="carril"
          name="YearThread · horizontal · highlight"
          use="Con una pregunta elegida (el filtro ?pregunta=), las demás ventanas se atenúan. Forzado en horizontal: debajo de 736 px se desplaza dentro de su propio marco."
          stage="global-primary"
        >
          <Figure
            eyebrow="Oficio"
            caption="Las ventanas de Valentina que hablan de su oficio, en su lugar del año."
          >
            <YearThread
              weeks={WEEKS}
              knots={VALENTINA}
              today={TODAY}
              orientation="horizontal"
              highlight="oficio"
              label="Ventanas de Valentina sobre Oficio"
            />
          </Figure>
        </Specimen>

        <Specimen
          id="paneles"
          name="Panes · YearThread vertical · QuestionTally"
          use="Desde 1024 px, la figura queda a la vista mientras la columna de lectura se desplaza. El hilo vertical, más reciente primero, es también la lista de ventanas."
          stage="global-primary"
        >
          <Panes
            ratio="even"
            figure={
              <Figure
                eyebrow="Las cuatro preguntas"
                caption="De qué han hablado sus once ventanas. No es una calificación."
              >
                <QuestionTally
                  counts={counts}
                  current="oficio"
                  hrefs={Object.fromEntries(
                    PDP_QUESTIONS.map((q) => [q, `?pregunta=${q}#paneles`]),
                  )}
                />
              </Figure>
            }
          >
            <Figure
              eyebrow="Una ventana por fila"
              caption="Las once ventanas de Valentina, de la más reciente a la primera."
            >
              <YearThread
                weeks={WEEKS}
                knots={VALENTINA}
                today={TODAY}
                orientation="vertical"
                order="newest-first"
                label="Ventanas de Valentina, la más reciente primero"
              />
            </Figure>
          </Panes>
        </Specimen>

        <Specimen
          id="huecos"
          name="YearThread · semanas sin ventana y semana difícil"
          use="Una línea fina cruza las semanas sin ventana; la semana difícil es un nudo abierto, no una alarma."
          stage="global-secondary"
        >
          <Figure
            eyebrow="El hilo de Mateo"
            caption="Siete ventanas hasta hoy. Las semanas sin ventana se ven como una línea fina."
          >
            <YearThread
              weeks={WEEKS}
              knots={MATEO}
              today={TODAY}
              label="Ventanas de Mateo en 2027"
            />
          </Figure>
        </Specimen>

        <Specimen
          id="mini"
          name="YearThread · mini · una por etapa"
          use="El año de un vistazo en Inicio. Sin etiquetas salvo «Hoy»; toda la tira es un enlace al hilo."
        >
          <div className="grid gap-8 tablet:grid-cols-3">
            {(
              [
                ["early-years", "Thiago", "Sala de 4 años · Early Years", THIAGO],
                ["global-primary", "Valentina", "4.º B · Global Primary", VALENTINA],
                ["global-secondary", "Mateo", "3.º A · Global Secondary", MATEO],
              ] as const
            ).map(([stage, name, tag, knots]) => (
              <div key={name} data-stage={stage} className="flex min-w-0 flex-col gap-3">
                <div className="flex flex-col">
                  <span className="font-voice text-30 leading-none font-semibold">{name}</span>
                  <Record>{tag}</Record>
                </div>
                <YearThread
                  weeks={WEEKS}
                  knots={knots.map((k) => ({ ...k, href: undefined }))}
                  today={TODAY}
                  size="mini"
                  href="#hilo"
                  label={`Ver el hilo de ${name}`}
                />
              </div>
            ))}
          </div>
        </Specimen>

        <Specimen
          id="vacio"
          name="YearThread · sin ventanas todavía"
          use="Primera semana del año: el hilo está por venir. La pantalla dice cuándo llega la primera ventana."
          stage="global-primary"
        >
          <Figure
            eyebrow="El hilo de Valentina"
            caption="Todavía no hay ventanas este año. Cada viernes se suma un punto."
          >
            <YearThread
              weeks={WEEKS_AT_START}
              knots={[]}
              today={1}
              label="Ventanas de Valentina en 2027"
            />
          </Figure>
        </Specimen>

        <Specimen
          id="detras"
          name="Tally · tono de etapa"
          use="Cuentas con etiqueta, en barras horizontales: lo que hay detrás de las ventanas por tipo y por área."
          stage="global-primary"
        >
          <div className="grid gap-12 tablet:grid-cols-2 tablet:gap-8 lg:gap-12">
            <Figure
              eyebrow="Lo que hay detrás"
              caption="Qué acompaña a sus once ventanas. Cuenta filas; no mide a nadie."
            >
              <Tally
                items={BEHIND_KINDS}
                unit={{ one: "ventana", other: "ventanas" }}
                label="Filas por tipo"
              />
            </Figure>
            <Figure
              eyebrow="Por área"
              caption="Las ventanas que vienen de una unidad del sílabo, por área."
            >
              <Tally
                items={BEHIND_AREAS}
                unit={{ one: "ventana", other: "ventanas" }}
                label="Ventanas por área"
              />
            </Figure>
          </div>
        </Specimen>

        <Specimen
          id="recorrido"
          name="Steps · cuentas y estados"
          use="Un camino por pasos. Con cuentas, las barras forman la escalera (una fila por paso debajo de 560 px). Con estados, el paso actual es un nudo de la etapa."
        >
          <Figure
            eyebrow="El recorrido de la semana · 4.º B"
            caption="Cuántas ventanas llegaron a cada paso esta semana, de 18 estudiantes."
            source="Ventanas de la semana 12 · al lunes 7:00 a. m."
          >
            <Steps
              steps={PIPELINE}
              of={18}
              unit={{ one: "ventana", other: "ventanas" }}
              label="El recorrido de la semana"
            />
          </Figure>
          <div data-stage="global-secondary">
            <Figure
              eyebrow="Paradise Ascend"
              caption="Dónde está Mateo en su camino. Lo ayuda a decidir; no lo empuja."
            >
              <Steps steps={ASCEND} label="Paradise Ascend" />
            </Figure>
          </div>
        </Specimen>

        <Specimen
          id="ascend"
          name="AscendPath · el camino de Paradise Ascend"
          use="Un hilo por los once pasos de 1.º a 5.º, con un nudo donde hay algo registrado. Desde «Compara», tres rutas iguales lado a lado: una decisión es un rombo en su ruta, una pregunta abierta un anillo. Vertical bajo 600 px de su contenedor, horizontal desde 600 px, con las mismas palabras debajo."
          stage="global-secondary"
        >
          <div className="flex flex-col gap-16">
            {ASCEND_GALLERY.map((g) => (
              <Figure
                key={g.key}
                eyebrow={`${g.name} · ${g.title}`}
                headingLevel={3}
                caption={ascendCaption(g.path, "familia", g.name)}
              >
                <div className="flex flex-col gap-8">
                  <AscendLegend path={g.path} />
                  <AscendPath
                    path={g.path}
                    name={g.name}
                    audience="familia"
                    anchor={`galeria-${g.key}`}
                    label={`El camino de ${g.name}, paso a paso`}
                  />
                </div>
              </Figure>
            ))}
          </div>
        </Specimen>

        <Specimen
          id="telar"
          name="Loom · el telar de una sección"
          use="Estudiantes hacia abajo, semanas a lo ancho: un nudo por ventana entregada, el estado de esta semana y las preguntas que ya se trataron. A 320 px se desplaza dentro de su marco con los nombres fijos."
          stage="global-primary"
        >
          <Figure
            eyebrow="El telar de 4.º B"
            caption="A quién y de qué ha mirado la sección este año. Cada celda lleva a su ventana."
            legend={TELAR_LEGEND}
          >
            <Loom
              weeks={WEEKS.slice(0, 20)}
              today={TODAY}
              rows={telar()}
              rowHeader="Estudiante"
              caption="Ventanas de 4.º B, semanas 1 a 20"
              aside={PDP_QUESTIONS.map((q) => ({
                key: q,
                label: PDP_LABEL[q],
                short: q === "ser" ? "Ser" : `${PDP_LABEL[q].slice(0, 3)}.`,
              }))}
            />
          </Figure>
        </Specimen>

        <Specimen
          id="tela"
          name="Loom · la tela del colegio"
          use="Secciones hacia abajo, semanas a lo ancho: cada cuadro se llena según cuántos de la sección recibieron ventana. Tonos neutros; la etapa va en la etiqueta."
        >
          <Figure
            eyebrow="La tela"
            caption="Dónde ha mirado el colegio y dónde no, semana por semana. Solo cuentas."
            legend={TELA_LEGEND}
            source="Ventanas entregadas por sección · datos ficticios"
          >
            <Loom
              weeks={WEEKS.slice(0, 20)}
              today={TODAY}
              rows={tela()}
              rowHeader="Sección"
              caption="Parte de cada sección con ventana, semanas 1 a 20"
            />
          </Figure>
        </Specimen>

        <Specimen
          id="tendencia"
          name="SmallMultiples · eje de semanas compartido"
          use="Varias series pequeñas con la misma escala. La cuenta de la semana mostrada va junto a cada nombre; la tabla oculta tiene todas."
        >
          <Figure
            eyebrow="Tendencia · 4.º B"
            caption="Semana a semana, de 18 estudiantes. Solo cuentas, sin metas."
            legend={WEEKS_LEGEND}
            source="Ventanas de 4.º B · semanas 1 a 12"
          >
            <SmallMultiples
              weeks={WEEKS}
              today={TODAY}
              series={section4bTrend()}
              label="Ventanas de 4.º B por semana"
            />
          </Figure>
        </Specimen>

        <Specimen
          id="papel"
          name="Figure · sobre papel"
          use="Una figura puede ir sobre la superficie papel; las marcas abiertas toman ese fondo."
          stage="global-primary"
        >
          <Stack gap={24}>
            <Figure
              surface="paper"
              eyebrow="Las cuatro preguntas"
              caption="De qué han hablado sus once ventanas. No es una calificación."
            >
              <QuestionTally counts={counts} units={false} />
            </Figure>
          </Stack>
        </Specimen>
      </main>
    </Page>
  );
}
