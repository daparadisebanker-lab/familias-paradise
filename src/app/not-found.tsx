import { ButtonLink, Eyebrow, FamilyScreen, Imagotype, TopBar } from "@/components/ui";
import { tieShortWords } from "@/lib/format";

export default function NotFound() {
  return (
    <FamilyScreen>
      <TopBar left={<Imagotype />} />
      <main className="flex flex-col gap-4 px-6 py-12">
        <Eyebrow as="h1">No encontrada</Eyebrow>
        <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
          {tieShortWords("Esta página no existe o no es para su cuenta.")}
        </p>
        <p className="m-0 text-muted">
          {tieShortWords(
            "Si llegó desde un enlace, puede que haya vencido. Entre de nuevo y la buscamos juntos.",
          )}
        </p>
        <div className="pt-4">
          <ButtonLink href="/">Ir al inicio</ButtonLink>
        </div>
      </main>
    </FamilyScreen>
  );
}
