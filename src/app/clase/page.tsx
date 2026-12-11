import { redirect } from "next/navigation";

import { Eyebrow } from "@/components/ui";
import { PHOTOS } from "@/content/photos";
import { getActor, homeFor } from "@/lib/auth/guards";

import { Door } from "../(acceso)/Door";

import { ClassCodeForm } from "./ClassCodeForm";

export const metadata = { title: "Entrar con el código de la clase" };

/**
 * E9-04: Global Secondary students sign in with a one-time code their tutor issues in
 * tutor time (D-07). No password, no personal e-mail. The session lasts three hours.
 */
export default async function ClassCodePage() {
  const actor = await getActor();
  if (actor.kind !== "anonymous") redirect(homeFor(actor));
  return (
    <Door
      stage="global-secondary"
      right="Estudiantes"
      photo={PHOTOS["campus-05-cancha-a"]}
      note="La sesión dura tres horas. En una computadora compartida, cierre la sesión al terminar."
    >
      <div className="flex flex-col gap-4">
        <Eyebrow as="h1">Global Secondary · Tutoría</Eyebrow>
        <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-60">
          Escriba el código que le dio su tutoría.
        </p>
      </div>
      <ClassCodeForm />
    </Door>
  );
}
