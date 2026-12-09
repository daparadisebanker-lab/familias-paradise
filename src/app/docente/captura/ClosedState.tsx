import { Eyebrow, Record } from "@/components/ui";

/**
 * No open capture week: after Friday 3:00 p. m., on weekends, in a holiday week, or when
 * the whole section has no classes. Says when capture opens again.
 */
export function ClosedState({
  header,
  reason,
  sectionName,
  next,
}: {
  header: string;
  reason: "closed" | "holiday" | "none" | "sin_clases";
  sectionName: string;
  next: string | null;
}) {
  const title =
    reason === "closed"
      ? "La captura de esta semana cerró."
      : reason === "holiday"
        ? "Esta semana no hay ventanas."
        : reason === "sin_clases"
          ? `Esta semana no hay clases en ${sectionName}.`
          : "Hoy no hay captura.";
  const help =
    reason === "closed"
      ? "Lo grabado hasta el viernes a las 3:00 p. m. ya está en su revisión."
      : reason === "sin_clases"
        ? "Nadie de la sección recibe ventana esta semana."
        : "Los momentos se graban de lunes a viernes.";
  return (
    <section className="flex flex-col gap-4 px-6 pt-4 pb-12">
      <Record tone="on-night">{header}</Record>
      <Eyebrow as="h1" tone="on-night" className="pt-8">
        Captura
      </Eyebrow>
      <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
        {title}
      </p>
      <p className="m-0 text-16 text-on-night-muted">{help}</p>
      {next ? (
        <Record tone="on-night" className="border-t border-night-soft pt-4">
          Vuelve a abrir el {next}
        </Record>
      ) : null}
    </section>
  );
}
