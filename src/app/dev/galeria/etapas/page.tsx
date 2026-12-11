import {
  DoorPage,
  STAGE_WORLDS,
  StageDoors,
  StageIcon,
  StageLogo,
  StageScope,
  StaffFrame,
  StaffRow,
} from "@/components/stage";
import { Eyebrow, Record, TextLink, TopBar } from "@/components/ui";
import { STAGES } from "@/lib/domain/enums";

import { JobPanel } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { SectionSwitch } from "@/components/docente/SectionSwitch";

import { requireDemo } from "../../guard";
import { FAMILIES, SLUG_STAGE, WORLDS, type GallerySlug } from "./fixtures";
import { IconSheet } from "./IconSheet";

export const metadata = { title: "Galería · Etapas: tres mundos" };

/**
 * The three stage worlds (DESIGN_GUIDE §13), with fictional data: the doors for one, two and
 * three children and two in the same stage; the three identities; the icon set per stage; the
 * staff frame per stage; and the containment proof. This page is the host: nothing on it is
 * styled by a world except inside each door's own scope.
 */
export default function StageGallery() {
  requireDemo();
  return (
    <DoorPage>
      <div className="flex min-h-dvh flex-col" data-gallery-host>
        <TopBar home="/dev/galeria" right="Datos ficticios" />
        <main className="mx-auto flex w-full max-w-page flex-col gap-16 px-6 pt-6 pb-24 tablet:px-8 lg:px-12 lg:pt-12">
          <header className="flex flex-col gap-3">
            <Eyebrow as="p">Galería · Etapas</Eyebrow>
            <h1 className="m-0 font-voice text-48 leading-none font-semibold tracking-[-0.02em] lg:text-60">
              Tres mundos, una casa.
            </h1>
            <p className="m-0 max-w-[60ch] text-muted">
              La app es la casa: crema, noche, calma. Cada etapa es un mundo con su propia
              naturaleza, al que se entra por una puerta y del que se sale sin dejar rastro.
            </p>
            <div className="flex flex-wrap gap-x-6">
              <TextLink
                href="/dev/galeria/etapas/iconos"
                className="inline-flex min-h-[44px] items-center"
              >
                Ver todos los íconos
              </TextLink>
              <TextLink
                href="/dev/galeria/etapas/prueba"
                className="inline-flex min-h-[44px] items-center"
              >
                Ver la prueba de contención
              </TextLink>
            </div>
          </header>

          <section aria-labelledby="puertas" className="flex flex-col gap-12">
            <Eyebrow as="h2">
              <span id="puertas">Las puertas · una por hijo</span>
            </Eyebrow>
            {FAMILIES.map((f, i) => (
              <div key={f.title} className="flex flex-col gap-4" data-family={i}>
                <div className="flex flex-col gap-1">
                  <h3 className="m-0 font-voice text-30 leading-[1.1] font-semibold">{f.title}</h3>
                  <p className="m-0 text-14 text-muted">{f.note}</p>
                </div>
                <StageDoors doors={f.doors} morph={i === 0} />
              </div>
            ))}
          </section>

          <section aria-labelledby="naturalezas" className="flex flex-col gap-6">
            <Eyebrow as="h2">
              <span id="naturalezas">Tres naturalezas</span>
            </Eyebrow>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {STAGES.map((stage) => {
                const w = STAGE_WORLDS[stage];
                return (
                  <StageScope
                    key={stage}
                    stage={stage}
                    as="article"
                    className="flex flex-col gap-4 rounded-panel p-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex flex-col gap-1">
                        <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">
                          {w.label} · {w.ages}
                        </p>
                        <h3 className="m-0 font-voice text-38 leading-[1.05] font-semibold">
                          {w.nature}
                        </h3>
                      </div>
                      <span className="fp-plate shrink-0 rounded-block p-2">
                        <StageLogo stage={stage} height={64} />
                      </span>
                    </div>
                    <p className="m-0">{w.voice}</p>
                    <dl className="m-0 flex flex-col gap-3">
                      {(
                        [
                          ["Superficie", w.traits.surface],
                          ["Forma", w.traits.shape],
                          ["Ritmo", w.traits.rhythm],
                          ["Tipo", w.traits.type],
                          ["Movimiento", w.traits.motion],
                        ] as const
                      ).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex flex-col gap-1 border-t border-(--world-rule) pt-3"
                        >
                          <dt className="fp-muted font-mono text-11 tracking-[0.1em] uppercase">
                            {k}
                          </dt>
                          <dd className="m-0 text-14 leading-[1.45]">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex flex-wrap gap-4 pt-2" aria-hidden="true">
                      {(["momento", "hilo", "bienestar", "futuro", "respuesta"] as const).map(
                        (n) => (
                          <StageIcon key={n} name={n} stage={stage} size={32} />
                        ),
                      )}
                    </div>
                  </StageScope>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="docentes" className="flex flex-col gap-6">
            <Eyebrow as="h2">
              <span id="docentes">Docentes · la etapa como marco de la sección</span>
            </Eyebrow>
            <p className="m-0 max-w-[60ch] text-muted">
              El trabajo queda sobre el fondo de la app; la etapa lo enmarca. Una docente con
              secciones en dos etapas cambia de mundo al cambiar de sección: cada sección es su
              propio marco y no deja nada al salir.
            </p>
            <div className="flex flex-col gap-8">
              {(Object.keys(WORLDS) as GallerySlug[]).map((slug) => {
                const w = WORLDS[slug];
                const stage = SLUG_STAGE[slug];
                const row = w.staff.rows.at(-1)!;
                return (
                  <StaffFrame
                    key={slug}
                    stage={stage}
                    section={w.staff.section}
                    role={w.staff.role}
                    counts={w.staff.counts}
                  >
                    <StaffRow
                      stage={stage}
                      icon={row.icon}
                      who={w.name}
                      what={row.what}
                      state={row.state}
                    />
                  </StaffFrame>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="semana-docente" className="flex flex-col gap-6">
            <Eyebrow as="h2">
              <span id="semana-docente">Portal docente · la semana en paneles</span>
            </Eyebrow>
            <p className="m-0 max-w-[60ch] text-muted">
              La casa de la docente: el trabajo de la semana en el orden en que pasa, lo más urgente
              primero. Cada panel tiene su área, el ícono de su etapa, una línea viva y un estado;
              debajo, dónde lo ve la familia, con el ícono de la familia. Un docente con secciones
              en dos etapas cambia de marco con el selector de secciones.
            </p>
            <SectionSwitch
              sections={[
                { id: "gp", name: "4.º B", stage: "global_primary", role: "teacher" },
                { id: "gs", name: "3.º A", stage: "global_secondary", role: "teacher" },
              ]}
              current="gp"
              base="/dev/galeria/etapas"
            />
            <div className="flex flex-col gap-8">
              {(Object.keys(WORLDS) as GallerySlug[]).map((slug) => {
                const w = WORLDS[slug];
                const stage = SLUG_STAGE[slug];
                return (
                  <SectionFrame
                    key={slug}
                    stage={stage}
                    section={w.staff.section}
                    role="tutor"
                    detail="Semana 12"
                    counts={w.staff.counts}
                  >
                    <ul className="fp-work">
                      <JobPanel
                        lead
                        stage={stage}
                        icon="asistencia"
                        title="Asistencia de hoy"
                        line="Sin registrar todavía. Todos empiezan como presentes."
                        state={{ kind: "pendiente", words: "Sin registrar" }}
                        href="#semana-docente"
                        meet={{ icon: "bienestar", words: "La familia lo ve en Bienestar" }}
                      />
                      <JobPanel
                        stage={stage}
                        index={1}
                        icon="captura"
                        title="Capturar un momento"
                        line="Faltan dos. La captura cierra el viernes, 3:00 p. m."
                        state={{ kind: "pendiente", words: "Faltan dos" }}
                        href="#semana-docente"
                        meet={{
                          icon: "momento",
                          words: "Se vuelve el Momento del viernes, solo con su aprobación",
                        }}
                      />
                      <JobPanel
                        stage={stage}
                        index={2}
                        icon="aviso"
                        title="Avisos y fechas"
                        line="Lo próximo, el lunes: una salida de campo."
                        state={{ kind: "en_curso", words: "Una fecha por venir" }}
                        href="#semana-docente"
                        meet={{
                          icon: "calendario",
                          words: "Llega al Calendario de las familias de la sección",
                        }}
                      />
                    </ul>
                  </SectionFrame>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="iconos" className="flex flex-col gap-6">
            <Eyebrow as="h2">
              <span id="iconos">Íconos · un sistema, tres inflexiones</span>
            </Eyebrow>
            <IconSheet />
          </section>

          <Record>Datos ficticios · Familias Paradise · galería de demostración</Record>
        </main>
      </div>
    </DoorPage>
  );
}
