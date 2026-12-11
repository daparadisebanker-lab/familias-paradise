import type { ReactNode } from "react";

import {
  BigFigure,
  Button,
  CheckSquare,
  ChildWords,
  Chip,
  DataRow,
  EmptyState,
  ErrorState,
  Eyebrow,
  FlagBlock,
  ListRow,
  LoadingState,
  NoDataState,
  PictureSlot,
  Record,
  StageTag,
  StatusLabel,
  TextLink,
} from "@/components/ui";
import { getMediaStore } from "@/lib/ports";
import { SEED_MEDIA } from "@/seed/media";

import { requireDemo } from "../guard";
import { V01Window } from "./V01Window";
import { WordmarkSheet } from "./WordmarkSheet";

export const metadata = { title: "Galería de componentes" };

function Specimen({
  title,
  children,
  stage,
}: {
  title: string;
  children: ReactNode;
  stage?: "early-years" | "global-primary" | "global-secondary";
}) {
  return (
    <section data-stage={stage} className="flex flex-col gap-4 border-t border-night pt-4">
      <Record>{title}</Record>
      {children}
    </section>
  );
}

/** Every component of src/components/ui with sample (fictional) data. */
export default async function Gallery() {
  requireDemo();
  const media = getMediaStore();
  return (
    <div className="flex flex-col gap-16 py-12">
      <header className="mx-auto flex w-full max-w-[880px] flex-col gap-2 px-6">
        <Eyebrow as="h1">Galería · datos ficticios</Eyebrow>
        <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em]">
          Tres voces, un Momento.
        </p>
        <TextLink
          href="/dev/galeria/ventana"
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Ver V01 sola, para comparar
        </TextLink>
        <TextLink
          href="/dev/galeria/figuras"
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Ver las figuras: el hilo, el telar, la tela
        </TextLink>
        <TextLink
          href="/dev/galeria/calendario"
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Ver el calendario: fechas y fuentes
        </TextLink>
        <TextLink
          href="/dev/galeria/espacios"
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Ver los espacios de la familia: paneles y estados
        </TextLink>
        <TextLink
          href="/dev/galeria/etapas"
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Ver las etapas: tres mundos, sus puertas y sus íconos
        </TextLink>
        <TextLink
          href="/dev/galeria/vivo"
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Ver el kit «vivo»: anillo, saludo, rieles y cifras
        </TextLink>
      </header>

      <div className="border-y border-line">
        <V01Window photoSrc={media.signedUrl(SEED_MEDIA.valentinaGraph)} />
      </div>

      <div className="mx-auto flex w-full max-w-[880px] flex-col gap-12 px-6">
        <Specimen title="Marca · Familias Paradise">
          <WordmarkSheet />
        </Specimen>

        <Specimen title="ChildWords · Early Years, con audio y transcripción" stage="early-years">
          <div className="-mx-6">
            <ChildWords
              variant="early-years"
              quote="La mía ya tomó agüita. Las otras también tenían sed."
              audio={{ src: media.signedUrl(SEED_MEDIA.thiagoVoice), seconds: 8 }}
              transcript="«La mía ya tomó agüita. Las otras también tenían sed.»"
              caption="Thiago, 4 años · grabado por su maestra"
            />
          </div>
        </Specimen>

        <Specimen title="PictureSlot · dibujo, foto y espacio vacío" stage="early-years">
          <PictureSlot
            kind="drawing"
            src={media.signedUrl(SEED_MEDIA.thiagoPlant)}
            alt="Dibujo de Thiago: su planta con raíces."
            caption="Dibujo de su planta"
          />
          <PictureSlot alt="" caption="Foto de la semana" />
        </Specimen>

        <Specimen title="Botones">
          <Button>Responder con mi voz</Button>
          <Button variant="secondary">Ver el hilo del año</Button>
          <Button variant="text">Ver los 11 Momentos de este año</Button>
        </Specimen>

        <Specimen title="Chips">
          <div className="flex flex-wrap gap-2">
            <Chip selected>Todas</Chip>
            <Chip>Ser</Chip>
            <Chip>Oficio</Chip>
            <Chip>Carácter</Chip>
            <Chip>Contribución</Chip>
          </div>
        </Specimen>

        <Specimen title="Etiquetas de etapa">
          <div data-stage="early-years">
            <StageTag>Sala de 4 años · Early Years</StageTag>
          </div>
          <div data-stage="global-primary">
            <StageTag>4.º B · Global Primary</StageTag>
          </div>
          <div data-stage="global-secondary">
            <StageTag>3.º A · Global Secondary</StageTag>
          </div>
        </Specimen>

        <Specimen title="Personal · checks, estados, alerta, cifra, filas">
          <div className="flex flex-wrap gap-6">
            <CheckSquare state="pass" label="Un hecho" />
            <CheckSquare state="fail" label="Sin adjetivos" />
            <CheckSquare state="na" label="Foto" />
          </div>
          <div className="flex flex-wrap gap-6">
            <StatusLabel status="lista" />
            <StatusLabel status="por_revisar" />
            <StatusLabel status="la_escribe_usted" />
          </div>
          <FlagBlock
            title="Adjetivo sin hecho: «muy bien»."
            action={<Button variant="secondary">Grabar de nuevo</Button>}
          >
            ¿Qué hizo exactamente, qué día y con qué? Treinta segundos más bastan.
          </FlagBlock>
          <div className="flex gap-12">
            <BigFigure value="15" label="Pasan los controles" />
            <BigFigure value="3" label="Por revisar" />
          </div>
          <div>
            <ListRow columns="minmax(0,1fr) auto">
              <span>Valentina Q.</span>
              <StatusLabel status="lista" />
            </ListRow>
            <ListRow columns="minmax(0,1fr) auto" selected>
              <span>Samuel T.</span>
              <StatusLabel status="por_revisar" />
            </ListRow>
            <ListRow columns="minmax(0,1fr) auto">
              <span>Bruno M.</span>
              <StatusLabel status="la_escribe_usted" />
            </ListRow>
          </div>
          <DataRow label="Fila de dato">
            Su meta es explicar un gráfico. Esta semana lo hizo.
          </DataRow>
        </Specimen>

        <Specimen title="Estados">
          <div className="-mx-6 bg-ground">
            <EmptyState />
            <LoadingState />
            <ErrorState />
            <NoDataState />
          </div>
        </Specimen>
      </div>
    </div>
  );
}
