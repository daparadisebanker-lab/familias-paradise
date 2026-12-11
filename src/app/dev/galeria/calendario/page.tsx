import type { ReactNode } from "react";

import {
  ActivityList,
  ActivityStrip,
  Agenda,
  DateBlock,
  KindLegend,
  MonthView,
  NextMomento,
} from "@/components/calendar";
import { Eyebrow, Page, Record, TextLink } from "@/components/ui";
import {
  EVENT_KINDS,
  forViewer,
  mergeSources,
  nextMomento,
  sourceLine,
  type EventSource,
} from "@/lib/calendar";
import { activitiesFor, activitySourceLine } from "@/lib/calendar/activities";
import { pendingSources, schoolCalendar } from "@/lib/calendar/sources";
import { STAGES } from "@/lib/domain/enums";

import { requireDemo } from "../../guard";
import {
  EXAMPLES,
  MOMENTOS,
  NOW,
  seedWeekNumbers,
  seedWeeks,
  TODAY,
  YEAR_FIRST,
  YEAR_LAST,
} from "./fixtures";

export const metadata = { title: "Galería del calendario" };

/** One specimen: the component's name in mono, what it shows, the component. */
function Specimen({
  id,
  name,
  use,
  children,
}: {
  id: string;
  name: string;
  use: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex min-w-0 flex-col gap-6 border-t border-night pt-4">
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

/** A frame as wide as a phone (390 px, narrower on a narrower screen), labelled. */
function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full max-w-[390px] min-w-0 flex-col gap-3">
      <Record>Teléfono · 390 px</Record>
      {children}
    </div>
  );
}

function WideFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <Record>Ancho completo</Record>
      {children}
    </div>
  );
}

const PENDING_NOTE =
  "Las fechas del colegio (bimestres, informes, conferencias, evaluaciones, feriados y el día de cada actividad) aparecerán aquí, cada una con su fuente, cuando el colegio las cargue.";

/** Source lines in every form (examples of the form, not dates). */
const SOURCE_SPECIMENS: { source: EventSource; note: string }[] = [
  {
    source: { kind: "document", document: "plan-anual-2026", page: 12 },
    note: "Documento del colegio, con su página (la página es un ejemplo)",
  },
  {
    source: { kind: "norma", norm: "Decreto Legislativo N.° 713", article: "art. 6" },
    note: "Feriado nacional, con su norma (forma de la línea; la lista está pendiente)",
  },
  {
    source: { kind: "app", origin: "semanas" },
    note: "El Momento: el calendario de la aplicación",
  },
  {
    source: {
      kind: "app",
      origin: "registro",
      recordedBy: "la tutoría",
      recordedAt: "2027-05-21T15:10:00-05:00",
    },
    note: "Una fecha que alguien del colegio registró (ejemplo)",
  },
  {
    source: { kind: "registro", line: "Registrado por Prof. Diego R. · Jue 27 may" },
    note: "Un aviso que un docente publicó para su sección (public.school_events)",
  },
  { source: { kind: "demo" }, note: "Datos de ejemplo de esta galería" },
];

/**
 * /dev/galeria/calendario: the calendar's pieces in every state, at phone and full width.
 * School dates here are examples («Fecha de ejemplo»): the school's documents are pending.
 * Demo mode only.
 */
export default function CalendarGallery() {
  requireDemo();
  // Valentina's view: Global Primary, 4.º B. The Early Years example is filtered out.
  const valentina = { stage: "global_primary", grade: 4, sectionName: "4.º B" } as const;
  const withExamples = forViewer(mergeSources(MOMENTOS, EXAMPLES), valentina);
  const real = mergeSources(schoolCalendar(), MOMENTOS);
  const next = nextMomento(seedWeeks(), NOW)!;
  const weekNumbers = seedWeekNumbers();
  const pending = pendingSources();

  return (
    <Page width="page">
      <main className="flex flex-col gap-16 py-12 lg:gap-24">
        <header className="flex flex-col gap-3">
          <Eyebrow as="h1">Calendario · fechas de ejemplo</Eyebrow>
          <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] lg:text-60">
            Cada fecha, con su fuente.
          </p>
          <p className="m-0 max-w-[60ch] text-muted">
            Las fechas del colegio de esta página son ejemplos: los documentos que las contienen
            todavía no están cargados. Los Momentos salen del calendario semanal de la demo, cada
            viernes a las 4:00 p. m. Hoy es jueves 27 de mayo de 2027.
          </p>
          <Record>Fuentes pendientes: {pending.join(" · ")}</Record>
          <div className="flex flex-wrap gap-x-6">
            <TextLink href="/dev/galeria" className="flex min-h-[44px] items-center">
              Volver a la galería de componentes
            </TextLink>
          </div>
        </header>

        <Specimen
          id="bloque"
          name="DateBlock · tamaños y superficies"
          use="El día en la serif grande, el mes en mono. Pequeño (listas), mediano (Lo que viene, Inicio), grande (una sola fecha que importa). Sobre papel, noche y el tinte de la etapa."
        >
          <div className="flex flex-col gap-8" data-stage="global-primary">
            {(["paper", "night", "stage"] as const).map((surface) => (
              <div key={surface} className="flex flex-wrap items-start gap-6">
                <Record className="w-full">
                  {surface === "paper" ? "Papel" : surface === "night" ? "Noche" : "Tinte de etapa"}
                </Record>
                <DateBlock date="2027-05-28" size="sm" surface={surface} />
                <DateBlock date="2027-05-28" size="sm" surface={surface} weekday />
                <DateBlock
                  date="2027-05-28"
                  size="md"
                  surface={surface}
                  weekday
                  label="4:00 p. m."
                />
                <DateBlock date="2027-05-28" size="lg" surface={surface} weekday label="Hoy" />
                <DateBlock date="2027-05-31" end="2027-06-04" size="md" surface={surface} weekday />
                <DateBlock date="2028-01-03" size="md" surface={surface} year />
              </div>
            ))}
            <div className="flex flex-wrap items-start gap-6" data-stage="early-years">
              <Record className="w-full">Tinte de Early Years y de Global Secondary</Record>
              <DateBlock date="2027-05-28" size="md" surface="stage" weekday label="4:00 p. m." />
              <div data-stage="global-secondary">
                <DateBlock date="2027-05-28" size="md" surface="stage" weekday label="4:00 p. m." />
              </div>
            </div>
          </div>
        </Specimen>

        <Specimen
          id="marcas"
          name="KindMark · una marca por tipo de fecha"
          use="Cada tipo tiene su propia forma, así que se distinguen sin color. Solo el Momento lleva el color de la etapa, como relleno: es el único cuadrado con una cruz."
        >
          <div data-stage="global-primary" className="flex flex-col gap-4">
            <KindLegend kinds={EVENT_KINDS} today />
          </div>
        </Specimen>

        <Specimen
          id="proximo"
          name="NextMomento · Inicio de la familia"
          use="Cuándo llega el próximo Momento: el bloque de fecha, una frase y su fuente. En el Inicio de la familia, y debajo, pequeñas, las actividades del colegio de la etapa de cada hijo."
        >
          <div className="flex flex-col gap-8 tablet:flex-row tablet:gap-16">
            <NextMomento at={next} now={NOW} headingLevel={3} />
          </div>
        </Specimen>

        <Specimen
          id="agenda"
          name="Agenda · Lo que viene"
          use="Las próximas fechas para Valentina (Global Primary, 4.º B): una columna en un teléfono, una fila de columnas en una pantalla ancha. La actividad de Early Years no aparece: es de otra etapa."
        >
          <div data-stage="global-primary" className="flex flex-col gap-12">
            <PhoneFrame>
              <Agenda audience="familia" events={withExamples} now={NOW} headingLevel={3} />
            </PhoneFrame>
            <WideFrame>
              <Agenda audience="familia" events={withExamples} now={NOW} headingLevel={3} />
            </WideFrame>
          </div>
        </Specimen>

        <Specimen
          id="agenda-real"
          name="Agenda · solo fuentes reales"
          use="Lo que una familia vería hoy: solo el próximo Momento, porque las fechas del colegio están pendientes. Y la agenda sin ninguna fecha."
        >
          <div data-stage="global-primary" className="flex flex-col gap-12 tablet:flex-row">
            <PhoneFrame>
              <Agenda audience="familia" events={real} now={NOW} limit={1} headingLevel={3} />
            </PhoneFrame>
            <PhoneFrame>
              <Agenda
                audience="familia"
                events={[]}
                now={NOW}
                headingLevel={3}
                empty={PENDING_NOTE}
              />
            </PhoneFrame>
          </div>
        </Specimen>

        <Specimen
          id="mes-telefono"
          name="MonthView · teléfono"
          use="Mayo de 2027 en un teléfono: la grilla con sus marcas, hoy (regla negra), el día elegido, y el mes como lista, que es la lectura principal en un teléfono. Flechas, Inicio, Fin, Re Pág y Av Pág."
        >
          <div data-stage="global-primary">
            <PhoneFrame>
              <MonthView
                audience="familia"
                events={withExamples}
                today={TODAY}
                min={YEAR_FIRST}
                max={YEAR_LAST}
                headingLevel={3}
                title="Calendario de Valentina"
              />
            </PhoneFrame>
          </div>
        </Specimen>

        <Specimen
          id="mes-ancho"
          name="MonthView · ancho completo, con semanas del año escolar"
          use="En una pantalla ancha, la grilla y la lista lado a lado; cada día muestra sus títulos y cada fila su semana escolar. La revisión del bimestre cruza a junio."
        >
          <div data-stage="global-primary">
            <WideFrame>
              <MonthView
                audience="familia"
                events={withExamples}
                today={TODAY}
                min={YEAR_FIRST}
                max={YEAR_LAST}
                weekNumbers={weekNumbers}
                headingLevel={3}
              />
            </WideFrame>
          </div>
        </Specimen>

        <Specimen
          id="mes-real"
          name="MonthView · solo fuentes reales, sobre papel"
          use="Marzo de 2027 con lo que existe hoy: los Momentos y la semana sin Momento del calendario semanal. El mes no tiene fechas del colegio, y la nota bajo la lista lo dice."
        >
          <div data-stage="global-primary" className="rounded-panel bg-paper p-6">
            <MonthView
              audience="familia"
              events={real}
              today={TODAY}
              initialMonth="2027-03"
              min={YEAR_FIRST}
              max={YEAR_LAST}
              weekNumbers={weekNumbers}
              headingLevel={3}
              surface="paper"
              note={PENDING_NOTE}
            />
          </div>
        </Specimen>

        <Specimen
          id="mes-vacio"
          name="MonthView · un mes sin ninguna fecha"
          use="Fuera del año escolar de la demo: nada que marcar, y una nota que dice por qué."
        >
          <div data-stage="global-primary">
            <PhoneFrame>
              <MonthView
                audience="familia"
                events={[]}
                today={TODAY}
                initialMonth="2027-02"
                headingLevel={3}
                note={PENDING_NOTE}
              />
            </PhoneFrame>
          </div>
        </Specimen>

        <Specimen
          id="actividades"
          name="ActivityList · actividades del colegio, sin fecha"
          use="El plan de actividades 2027 del colegio: catorce actividades con su área, cada cuánto y sus etapas, y ninguna fecha. Nunca se ponen en un día del calendario: se listan por etapa. Los exámenes de Cambridge English siempre con la frase de BEST English Centre."
        >
          <div className="flex flex-col gap-12">
            <ActivityList
              audience="familia"
              headingLevel={3}
              groups={STAGES.map((stage) => ({ stage, activities: activitiesFor(stage) }))}
            />
            <PhoneFrame>
              <Record>En el Inicio de la familia Quispe Torres (tres etapas)</Record>
              <ActivityStrip
                groups={[
                  {
                    stage: "early_years",
                    names: ["Thiago"],
                    activities: activitiesFor("early_years"),
                  },
                  {
                    stage: "global_primary",
                    names: ["Valentina"],
                    activities: activitiesFor("global_primary"),
                  },
                  {
                    stage: "global_secondary",
                    names: ["Mateo"],
                    activities: activitiesFor("global_secondary"),
                  },
                ]}
              />
            </PhoneFrame>
          </div>
        </Specimen>

        <Specimen
          id="fuentes"
          name="Línea de fuente · todas las formas"
          use="Toda fecha mostrada lleva una de estas líneas debajo. Las familias nunca leen el nombre de un documento interno del colegio: ven una línea general. El personal puede ver el documento y la página."
        >
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {SOURCE_SPECIMENS.map((s) => (
              <li key={s.note} className="flex flex-col gap-1 border-t border-line pt-4">
                <Record>Familia · {sourceLine(s.source, "familia")}</Record>
                <Record>Personal · {sourceLine(s.source, "personal")}</Record>
                <p className="m-0 text-14 text-muted">{s.note}</p>
              </li>
            ))}
            <li className="flex flex-col gap-1 border-t border-line pt-4">
              <Record>Familia · {activitySourceLine("familia")}</Record>
              <Record>Personal · {activitySourceLine("personal")}</Record>
              <p className="m-0 text-14 text-muted">Actividades del colegio (sin fecha)</p>
            </li>
          </ul>
        </Specimen>
      </main>
    </Page>
  );
}
