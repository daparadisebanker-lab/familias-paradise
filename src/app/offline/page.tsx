import { Eyebrow } from "@/components/ui";

import { Door } from "../(acceso)/Door";

export const metadata = { title: "Sin conexión" };

export default function Offline() {
  return (
    <Door>
      <div className="flex flex-col gap-4 pb-12">
        <Eyebrow as="h1">Sin conexión</Eyebrow>
        <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] text-balance lg:text-60 lg:leading-[1]">
          No hay internet en este momento.
        </p>
        <p className="m-0 text-muted">
          La ventana de la semana le espera. Vuelva a abrir el enlace cuando tenga señal.
        </p>
      </div>
    </Door>
  );
}
