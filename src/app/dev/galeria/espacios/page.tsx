import type { ReactNode } from "react";

import {
  ChildSwitch,
  SpaceGrid,
  SpacePanel,
  SpacePanelSkeleton,
  SpaceState,
} from "@/components/espacios";
import { Eyebrow, Page, Record, TextLink } from "@/components/ui";
import {
  SPACE_KEYS,
  SPACE_STATE_KINDS,
  SPACE_SURFACE,
  type SpaceSurface,
} from "@/lib/family/spaces/types";

import { requireDemo } from "../../guard";
import { CHILDREN, GALLERY, INICIO_SET, UNAVAILABLE } from "./fixtures";

export const metadata = { title: "Galería de espacios" };

const STATE_WORDS: Record<(typeof SPACE_STATE_KINDS)[number], string> = {
  nuevo: "Nuevo desde el lunes",
  pendiente: "Pendiente de su respuesta",
  por_venir: "Por venir en junio",
  en_curso: "Semana 3 de 10",
  al_dia: "Al día",
  sin_registros: "Todavía sin registros",
};

function Specimen({ title, use, children }: { title: string; use: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-6 border-t border-night pt-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-mono text-12 font-medium tracking-[0.06em] uppercase">{title}</h2>
        <p className="m-0 max-w-[64ch] text-muted">{use}</p>
      </div>
      {children}
    </section>
  );
}

/**
 * The family's espacios as panels (docs/DESIGN_GUIDE.md «Espacios y paneles»): the eight
 * on Inicio at phone and desktop widths, every space in every state it can take (empty, por
 * venir, failed), the loading skeletons, the state marks and the child switch for one, two
 * and three children. Fictional records only.
 */
export default function SpacesGallery() {
  requireDemo();
  return (
    <Page width="page" stage="global-primary">
      <main className="flex flex-col gap-16 py-12">
        <header className="flex flex-col gap-3">
          <Eyebrow as="p">Galería · datos ficticios</Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em]">
            Espacios y paneles
          </h1>
          <p className="m-0 max-w-[60ch] text-muted">
            Cada panel: un nombre, un estado, una figura, una frase viva sobre el hijo o la hija, y
            de dónde sale. Superficie papel, noche o el tono de la etapa, en ese ritmo.
          </p>
          <TextLink
            href="/dev/galeria"
            prefetch={false}
            className="inline-flex min-h-[44px] items-center self-start"
          >
            Volver a la galería
          </TextLink>
        </header>

        <Specimen
          title="Inicio · escritorio"
          use="Los ocho espacios de un hijo, en dos columnas desde 768 px. Ningún panel toca otro de su misma superficie."
        >
          <SpaceGrid label="Espacios de Valentina (escritorio)">
            {INICIO_SET.map((p) => (
              <li key={p.key} className="flex min-w-0 flex-col [&>a]:flex-1">
                <SpacePanel panel={p} />
              </li>
            ))}
          </SpaceGrid>
        </Specimen>

        <Specimen
          title="Inicio · teléfono, 390 px"
          use="Una columna, bloques de al menos 160 px, en el mismo ritmo de superficies. El tono es el de la etapa del hijo elegido."
        >
          <div data-stage="global-primary" className="w-full max-w-[390px] bg-ground">
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {INICIO_SET.map((p) => (
                <li key={p.key} className="flex flex-col">
                  <SpacePanel panel={p} />
                </li>
              ))}
            </ul>
          </div>
        </Specimen>

        {GALLERY.map((g) => (
          <Specimen
            key={g.title}
            title={`${g.title} · estados`}
            use="Cada estado que el espacio puede tomar, con las palabras que escribe su cargador."
          >
            <ul className="m-0 grid list-none grid-cols-1 gap-x-3 gap-y-8 p-0 md:grid-cols-2">
              {g.panels.map(({ note, panel }) => (
                <li key={note} className="flex flex-col gap-2">
                  <Record>{note}</Record>
                  <SpacePanel panel={panel} className="flex-1" />
                </li>
              ))}
            </ul>
          </Specimen>
        ))}

        <Specimen
          title="No disponible"
          use="El cargador falló: el panel lo dice con claridad y sigue siendo un camino hacia el espacio."
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(["paper", "night"] as SpaceSurface[]).map((s) => (
              <SpacePanel key={s} panel={UNAVAILABLE} surface={s} />
            ))}
          </div>
        </Specimen>

        <Specimen
          title="Cargando"
          use="Mientras llegan los paneles: el mismo tamaño, la misma superficie y el mismo ritmo, sin palabras."
        >
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:gap-3">
            {SPACE_KEYS.map((key) => (
              <SpacePanelSkeleton key={key} surface={SPACE_SURFACE[key]} />
            ))}
          </div>
        </Specimen>

        <Specimen
          title="Estados"
          use="Una forma y una palabra, nunca solo color. Sobre papel, el tono de la etapa y noche."
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(
              [
                ["paper", "bg-paper text-night"],
                ["stage", "bg-stage-tint text-night"],
                ["night", "bg-night text-on-night"],
              ] as const
            ).map(([s, cls]) => (
              <ul key={s} className={`m-0 flex list-none flex-col gap-3 rounded-panel p-6 ${cls}`}>
                {SPACE_STATE_KINDS.map((k) => (
                  <li key={k}>
                    <SpaceState kind={k} surface={s}>
                      {STATE_WORDS[k]}
                    </SpaceState>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </Specimen>

        <Specimen
          title="Selector de hijo"
          use="Con un hijo no aparece. Con dos o tres, los paneles siguen al hijo elegido."
        >
          <div className="flex flex-col gap-8">
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex flex-col gap-2">
                <Record>{n === 1 ? "Un hijo: sin selector" : `${n} hijos`}</Record>
                {n === 1 ? (
                  <p className="m-0 text-muted">(nada que elegir)</p>
                ) : (
                  <ChildSwitch
                    items={CHILDREN.slice(0, n)}
                    selectedId="a"
                    hrefFor={() => "/dev/galeria/espacios"}
                  />
                )}
              </div>
            ))}
          </div>
        </Specimen>
      </main>
    </Page>
  );
}
