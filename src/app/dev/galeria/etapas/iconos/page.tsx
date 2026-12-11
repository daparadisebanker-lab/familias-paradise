import { STAGE_ICON_GROUPS, STAGE_ICON_LABEL, STAGE_WORLDS, StageIcon } from "@/components/stage";
import { Eyebrow, Page, TextLink, TopBar } from "@/components/ui";
import { STAGES } from "@/lib/domain/enums";

import { requireDemo } from "../../../guard";
import { IconSheet } from "../IconSheet";

export const metadata = { title: "Galería · Íconos de etapa" };

/** The full icon sheet: each name in the three inflections side by side, then per world. */
export default function StageIconsGallery() {
  requireDemo();
  return (
    <Page width="page">
      <div className="-mx-6">
        <TopBar home="/dev/galeria/etapas" right="Íconos" />
      </div>
      <main className="flex flex-col gap-12 pt-6 pb-24">
        <header className="flex flex-col gap-3">
          <Eyebrow as="p">Galería · Etapas · íconos</Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-none font-semibold tracking-[-0.02em]">
            Un sistema, tres inflexiones.
          </h1>
          <p className="m-0 max-w-[62ch] text-muted">
            Una retícula de 24, un margen de 3, las marcas del producto (el nudo, el hilo, la cruz
            del Momento, la casa, el escalón). Early Years redondea y llena; Global Primary
            construye en módulos; Global Secondary traza con la línea más fina.
          </p>
          <TextLink
            href="/dev/galeria/etapas"
            className="inline-flex min-h-[44px] items-center self-start"
          >
            Volver a las puertas
          </TextLink>
        </header>

        <section aria-labelledby="comparar" className="flex flex-col gap-4">
          <Eyebrow as="h2">
            <span id="comparar">Cada ícono en las tres etapas · 20 y 48 px</span>
          </Eyebrow>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="font-mono text-11 tracking-[0.08em] text-muted uppercase">
                  <th className="py-2 pr-4 font-medium">Nombre</th>
                  {STAGES.map((s) => (
                    <th key={s} className="py-2 pr-4 font-medium" colSpan={2}>
                      {STAGE_WORLDS[s].label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {STAGE_ICON_GROUPS.flatMap((g) => g.names).map((name) => (
                  <tr key={name} className="border-t border-line">
                    <th scope="row" className="py-3 pr-4 text-14 font-medium">
                      {STAGE_ICON_LABEL[name]}
                    </th>
                    {STAGES.map((s) => [
                      <td key={`${s}-20`} className="py-3 pr-2 align-middle">
                        <StageIcon name={name} stage={s} size={20} />
                      </td>,
                      <td key={`${s}-48`} className="py-3 pr-6 align-middle">
                        <StageIcon name={name} stage={s} size={48} />
                      </td>,
                    ])}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="mundos" className="flex flex-col gap-4">
          <Eyebrow as="h2">
            <span id="mundos">En su mundo</span>
          </Eyebrow>
          <IconSheet />
        </section>
      </main>
    </Page>
  );
}
