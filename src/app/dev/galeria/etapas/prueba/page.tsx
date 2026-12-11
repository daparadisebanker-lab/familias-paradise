import { Eyebrow, Page, TextLink, TopBar } from "@/components/ui";

import { requireDemo } from "../../../guard";
import { ScopeProof } from "./ScopeProof";

export const metadata = { title: "Galería · Prueba de contención" };

/**
 * The host-unaffected proof (DESIGN_GUIDE §13, «Contención»). The host elements below carry
 * `data-host-probe`; a stage world mounts and unmounts beside them.
 */
export default function ScopeProofPage() {
  requireDemo();
  return (
    <Page width="page">
      <div className="-mx-6" data-host-probe="bar">
        <TopBar home="/dev/galeria/etapas" right="Prueba" />
      </div>
      <main className="flex flex-col gap-8 pt-6 pb-24">
        <header className="flex flex-col gap-3">
          <Eyebrow as="p">
            <span data-host-probe="eyebrow">Galería · Etapas · prueba</span>
          </Eyebrow>
          <h1
            data-host-probe="title"
            className="m-0 font-voice text-48 leading-none font-semibold tracking-[-0.02em]"
          >
            Sin residuo.
          </h1>
          <p data-host-probe="text" className="m-0 max-w-[60ch] text-muted">
            Un mundo de etapa vive en su propio subárbol. Al montarlo y desmontarlo, el documento,
            el cuerpo de la página y estos elementos del anfitrión calculan exactamente los mismos
            estilos.
          </p>
          <TextLink
            href="/dev/galeria/etapas"
            data-host-probe="link"
            className="inline-flex min-h-[44px] items-center self-start"
          >
            Volver a las puertas
          </TextLink>
        </header>
        <ScopeProof />
      </main>
    </Page>
  );
}
