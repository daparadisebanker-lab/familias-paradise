import { redirect } from "next/navigation";

import { FamilyScreen, PageFooter, TopBar } from "@/components/ui";
import { getActor, homeFor } from "@/lib/auth/guards";

import { SignInForm } from "./SignInForm";

export const metadata = { title: "Entrar" };

/**
 * E1-04 (families) and E1-05 (staff, by code to the school e-mail until SSO is decided).
 * Not designed in the reference: built to DESIGN_GUIDE §8 (one voice per block, the serif
 * headline as the one thing to read, one primary action, the record in mono).
 */
export default async function SignInPage() {
  const actor = await getActor();
  if (actor.kind !== "anonymous") redirect(homeFor(actor));
  return (
    <FamilyScreen>
      <TopBar right="Familias" />
      <main className="flex flex-col px-6 pt-12">
        <SignInForm />
      </main>
      <PageFooter
        record="Sin contraseñas · el código vence en diez minutos"
        note="¿Cambió de celular o de correo? Avise a la oficina de la escuela."
      />
    </FamilyScreen>
  );
}
