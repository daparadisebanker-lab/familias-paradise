import { redirect } from "next/navigation";

import { Eyebrow, FamilyScreen, PageFooter, TopBar } from "@/components/ui";
import { getActor, homeFor } from "@/lib/auth/guards";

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
    <FamilyScreen stage="global-secondary">
      <TopBar right="Estudiantes" />
      <main className="flex flex-col gap-8 px-6 pt-8">
        <div className="flex flex-col gap-2">
          <Eyebrow as="h1">Global Secondary · Tutoría</Eyebrow>
          <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em]">
            Escriba el código que le dio su tutoría.
          </p>
        </div>
        <ClassCodeForm />
      </main>
      <PageFooter note="La sesión dura tres horas. En una computadora compartida, cierre la sesión al terminar." />
    </FamilyScreen>
  );
}
