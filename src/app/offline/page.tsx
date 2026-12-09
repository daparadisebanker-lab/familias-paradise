import { Eyebrow, FamilyScreen, TopBar } from "@/components/ui";

export const metadata = { title: "Sin conexión" };

export default function Offline() {
  return (
    <FamilyScreen>
      <TopBar />
      <main className="flex flex-col gap-4 px-6 py-12">
        <Eyebrow as="h1">Sin conexión</Eyebrow>
        <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
          No hay internet en este momento.
        </p>
        <p className="m-0 text-muted">
          La ventana de la semana le espera. Vuelva a abrir el enlace cuando tenga señal.
        </p>
      </main>
    </FamilyScreen>
  );
}
