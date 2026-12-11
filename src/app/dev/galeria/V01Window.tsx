import {
  ButtonLink,
  ChildWords,
  DataRow,
  DataSection,
  FamilyScreen,
  Moment,
  NameBlock,
  NightBlock,
  PageFooter,
  TopBar,
  WindowHero,
} from "@/components/ui";

/**
 * The reference screen V01 (Global Primary) assembled from the library, with the copy of
 * design/reference/static-html/V01-Ventana-Primary.html. Used by the gallery and by the
 * pixel comparison (scripts/compare-v01.mjs).
 */
export function V01Window({ photoSrc }: { photoSrc: string | null }) {
  return (
    <FamilyScreen stage="global-primary">
      <TopBar right="Sem 12 · 17–21 may" />
      <WindowHero
        windowKey="galeria-v01"
        photo={
          photoSrc
            ? {
                src: photoSrc,
                alt: "Gráfico de barras con el largo de las plumas de los pavos reales, hecho por el equipo de Valentina.",
              }
            : null
        }
      />
      <NameBlock name="Valentina" stageLabel="4.º B · Global Primary" rise />
      <Moment signedBy="Prof. Lucía M., su tutora" date="Jue 20 may">
        Lideró a su equipo en el proyecto de la granja: midieron las plumas de los pavos reales y
        ella explicó el gráfico a toda la clase.
      </Moment>
      <ChildWords
        quote="Me puse nerviosa. Pero cuando vi que entendían el gráfico, se me pasó."
        caption="Valentina, 9 años · ella eligió compartirlo"
      />
      <DataSection eyebrow="Lo que hay detrás">
        <DataRow label="Lo que aprendió">
          Ciencia y Tecnología: medir, registrar y representar datos en un gráfico.
        </DataRow>
        <DataRow label="Su Mapa Personal · Oficio">
          Su meta era «explicar un gráfico para que todos lo entiendan». Esta semana la consolidó.
        </DataRow>
        <DataRow label="El valor que se vio · Confianza">
          Su equipo le encargó presentar. Ella cumplió.
        </DataRow>
      </DataSection>
      <NightBlock
        eyebrow="Pregunta para la cena"
        question="¿Qué descubriste al medir las plumas?"
        guidance="Pregunte y espere. No le dé la respuesta."
        footnote="Práctica de mayo · Ruta de familias"
      />
      <section className="flex flex-col gap-3 px-6 pt-12">
        <p className="m-0 font-voice text-30 leading-[1.1] font-semibold">
          Después de la cena, cuéntenos cómo les fue.
        </p>
        <ButtonLink href="#">Responder con mi voz</ButtonLink>
        <ButtonLink href="#" variant="text">
          Ver los 11 Momentos de este año
        </ButtonLink>
      </section>
      <PageFooter
        record="El próximo Momento llega el viernes 28, 4:00 p. m."
        note="Solo ustedes y su tutora ven esta página."
      />
    </FamilyScreen>
  );
}
