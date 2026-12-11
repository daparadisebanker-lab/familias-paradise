import { JobPanel } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { STAGE_WORLDS, StageScope } from "@/components/stage";
import { Eyebrow, Record, TextLink, TopBar } from "@/components/ui";
import {
  Bars,
  BigDay,
  Bubbles,
  DayTimeline,
  Gauge,
  Greeting,
  InitialsCluster,
  ListRow,
  MessageCard,
  Meter,
  Pill,
  PillSwitch,
  SpaceRing,
  StatTile,
  StatTiles,
  WeekRail,
  type RingSpace,
} from "@/components/vivo";
import { STAGES, type Stage } from "@/lib/domain/enums";
import { spaceName, SPACE_KEYS } from "@/lib/family/spaces/types";

import { requireDemo } from "../../guard";

export const metadata = { title: "Galería · Vivo" };

/** Fictional states for the ring: one of each kind, as a real child's eight spaces might be. */
const RING_STATES: RingSpace["state"][] = [
  { kind: "al_dia", label: "Registro al día" },
  { kind: "nuevo", label: "Nuevo desde el lunes" },
  { kind: "al_dia", label: "Lo decide ella" },
  { kind: "por_venir", label: "Por venir en junio" },
  { kind: "pendiente", label: "Pendiente de su respuesta" },
  { kind: "en_curso", label: "Semana 3 de 10" },
  { kind: "en_curso", label: "Práctica de mayo" },
  { kind: "sin_registros", label: "Todavía sin registros" },
];
const NAMES: Record<Stage, string> = {
  early_years: "Thiago",
  global_primary: "Valentina",
  global_secondary: "Mateo",
};
function ring(stage: Stage): RingSpace[] {
  return SPACE_KEYS.map((key, i) => ({
    key,
    name: spaceName(key, stage),
    href: "#anillo",
    state: RING_STATES[i]!,
  }));
}

const NOW = "2027-05-27T15:00:00.000Z"; // Jue 27 may, 10:00 a. m. en Lima

/**
 * The «vivo» kit (DESIGN_GUIDE §15): the owner's five references as this product's pieces,
 * with fictional data, on the host and inside each of the three worlds. Every count is whole
 * and every state is a shape and a word; the ring carries no score.
 */
export default function VivoGallery() {
  requireDemo();
  return (
    <div className="flex min-h-dvh flex-col" data-gallery-host>
      <TopBar home="/dev/galeria" right="Datos ficticios" />
      <main className="mx-auto flex w-full max-w-page flex-col gap-16 px-6 pt-6 pb-24 tablet:px-8 lg:px-12 lg:pt-12">
        <Greeting
          eyebrow="Galería · Vivo"
          hello="Buenos días"
          name="Rosa"
          status="Llegaron 2 de 3 Momentos de esta semana; uno sin abrir."
        />
        <p className="m-0 max-w-[64ch] text-muted">
          Quince piezas tomadas de las cinco referencias del dueño: el color como superficie, una
          sola cosa enorme por pantalla, la figura dentro de cada bloque, formas suaves, noche al
          lado de crema y el tiempo visible. Sin sombras, sin degradados, sin puntajes: solo cuentas
          enteras.
        </p>

        <section aria-labelledby="mundos" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="mundos">En los tres mundos · 6 anillo, 7 mensaje, 10 selector, 3 día</span>
          </Eyebrow>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {STAGES.map((stage) => (
              <StageScope
                key={stage}
                stage={stage}
                variant="familia"
                className="flex flex-col gap-6 rounded-panel p-6"
                data-vivo-world={stage}
              >
                <Record tone="inherit">
                  {STAGE_WORLDS[stage].label} · {STAGE_WORLDS[stage].nature}
                </Record>
                <SpaceRing name={NAMES[stage]} stage={stage} spaces={ring(stage)} />
                <PillSwitch
                  label="Hijos"
                  items={[
                    { href: "#a", label: "Mateo", current: stage === "global_secondary" },
                    { href: "#b", label: "Valentina", current: stage === "global_primary" },
                    { href: "#c", label: "Thiago", current: stage === "early_years" },
                  ]}
                />
                <MessageCard
                  from="Su tutora · esta semana"
                  action={{ href: "#m", label: "Ver el Momento" }}
                  tone={stage === "global_secondary" ? "paper" : "stage"}
                >
                  Explicó el gráfico de su equipo sin mirar sus notas.
                </MessageCard>
                <BigDay date="2027-05-28" spoken="viernes 28 de mayo">
                  <Eyebrow tone="inherit">Próximo Momento</Eyebrow>
                  <p className="m-0">Llega el viernes 28, 4:00 p. m.</p>
                </BigDay>
              </StageScope>
            ))}
          </div>
        </section>

        <section aria-labelledby="tiempo" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="tiempo">El tiempo visible · 4 la semana, 13 el día</span>
          </Eyebrow>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <WeekRail
              today="2027-05-27"
              nowAt={NOW}
              nowLabel="10:00 a. m."
              events={[
                {
                  day: "2027-05-28",
                  at: "2027-05-28T20:00:00.000Z",
                  when: "Vie · 3:00 p. m.",
                  text: "Cierra la captura de la semana",
                },
                {
                  day: "2027-05-28",
                  at: "2027-05-28T21:00:00.000Z",
                  when: "Vie · 4:00 p. m.",
                  text: "Salen los Momentos aprobados a las familias",
                },
                {
                  day: "2027-05-26",
                  at: "2027-05-26T13:30:00.000Z",
                  when: "Mié · 8:30 a. m.",
                  text: "Asistencia registrada",
                },
              ]}
            />
            <DayTimeline
              nowAt={NOW}
              nowLabel="10:00"
              items={[
                { at: "2027-05-27T13:15:00.000Z", time: "8:15", title: "Asistencia de hoy" },
                {
                  at: "2027-05-27T16:00:00.000Z",
                  time: "11:00",
                  title: "Tutoría",
                  detail: "Fecha de ejemplo",
                },
                { at: "2027-05-27T19:00:00.000Z", time: "2:00", title: "Revisar borradores" },
              ]}
            />
          </div>
        </section>

        <section aria-labelledby="trabajo" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="trabajo">El trabajo · 1 bloque de color, 11 tarjeta, 15 iniciales</span>
          </Eyebrow>
          {STAGES.map((stage) => (
            <SectionFrame
              key={stage}
              stage={stage}
              section={
                stage === "early_years"
                  ? "Sala de 4 años"
                  : stage === "global_primary"
                    ? "4.º B"
                    : "3.º A"
              }
              role="tutor"
              detail="Semana 13"
              counts={[{ icon: "borrador", text: "15 de 18 con momento" }]}
            >
              <ul className="fp-work">
                <JobPanel
                  stage={stage}
                  icon="captura"
                  title="Capturar un momento"
                  line="Faltan tres: Renata C., Fabián C., Samuel T. La captura cierra el viernes 28 de mayo, 3:00 p. m."
                  state={{ kind: "pendiente", words: "Faltan tres" }}
                  href="#captura"
                  meet={{ icon: "momento", words: "Se vuelve el Momento del viernes" }}
                  progress={{ done: 15, of: 18, label: "con momento" }}
                  people={["Renata C.", "Fabián C.", "Samuel T."]}
                  lead
                />
                <JobPanel
                  stage={stage}
                  icon="revision"
                  title="Revisión del viernes"
                  line="Faltan 14 de 15 por aprobar. Se envían el viernes a las 4:00 p. m."
                  state={{ kind: "por_venir", words: "El viernes" }}
                  href="#revision"
                  progress={{ done: 1, of: 15, label: "aprobados" }}
                  index={1}
                />
                <JobPanel
                  stage={stage}
                  icon="respuestas"
                  title="Respuestas de las familias"
                  line="Una respuesta sin leer."
                  state={{ kind: "en_curso", words: "Una sin leer" }}
                  href="#respuestas"
                  index={2}
                />
              </ul>
            </SectionFrame>
          ))}
        </section>

        <section aria-labelledby="lista" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="lista">14 la fila que abre su detalle · pills</span>
          </Eyebrow>
          <div data-stage="global-secondary" className="flex max-w-[560px] flex-col gap-4">
            <ul className="fp-v-rows">
              <ListRow href="#1" name="Camila R." meta="Escribió el jueves · 3.º A" open />
              <ListRow
                href="#2"
                name="Diego P."
                meta="Sin escribir todavía"
                pill={<Pill tone="soft">Código</Pill>}
              />
              <ListRow href="#3" name="Lucía V." meta="Escribió el jueves · 3.º A" />
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <Pill>En curso</Pill>
              <Pill tone="soft">Por venir</Pill>
              <Pill tone="paper">Vie · 4:00 p. m.</Pill>
              <InitialsCluster
                names={["Renata C.", "Fabián C.", "Samuel T.", "Ana M.", "Luis Q."]}
              />
            </div>
            <Meter done={15} of={18} label="con momento" />
          </div>
        </section>

        <section aria-labelledby="direccion" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="direccion">12 las cifras de la dirección · n de N, nunca %</span>
          </Eyebrow>
          <StatTiles label="La semana 12 en cuentas" cols={3}>
            <StatTile
              title="Recibieron su Momento"
              aside="Sem 12"
              done={109}
              of={120}
              unit="estudiantes"
              figure={<Gauge done={109} of={120} />}
              note="Un trazo por estudiante."
            />
            <StatTile
              title="Abiertos antes del lunes"
              done={73}
              of={109}
              unit="entregados"
              figure={
                <Bubbles
                  parts={[
                    { label: "abiertos", n: 73 },
                    { label: "sin abrir", n: 36 },
                  ]}
                />
              }
              note="73 abiertos, 36 sin abrir."
            />
            <StatTile
              title="Con respuesta de la familia"
              done={3}
              of={109}
              unit="entregados"
              figure={
                <Bars
                  series={[4, 7, 10, 5, 8, 7, 3].map((n, i) => ({ label: `s${i + 6}`, n }))}
                  shown={6}
                  scale={12}
                />
              }
              note="Semanas 6 a 12; la columna clara es la semana 12."
            />
          </StatTiles>
        </section>

        <section className="flex flex-col gap-3">
          <Eyebrow as="h2">8 y 9 · el dock y el riel</Eyebrow>
          <p className="m-0 max-w-[64ch] text-muted">
            La navegación del personal vive en el portal: en el teléfono, un dock de noche con
            «Captura» al centro; desde 1280 px, un riel de noche a la izquierda.
          </p>
          <TextLink href="/docente" className="inline-flex min-h-[44px] items-center self-start">
            Abrir el portal docente
          </TextLink>
        </section>
      </main>
    </div>
  );
}
