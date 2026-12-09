import { redirect } from "next/navigation";

import { Eyebrow, FamilyScreen, PageFooter, TopBar } from "@/components/ui";
import { getActor, homeFor } from "@/lib/auth/guards";

import { SignInForm } from "./SignInForm";

export const metadata = { title: "Entrar" };

export default async function SignInPage() {
  const actor = await getActor();
  if (actor.kind !== "anonymous") redirect(homeFor(actor));
  return (
    <FamilyScreen>
      <TopBar />
      <main className="flex flex-col gap-8 px-6 pt-8">
        <div className="flex flex-col gap-2">
          <Eyebrow as="h1">Familias Paradise</Eyebrow>
          <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em]">
            Entrar sin contraseña.
          </p>
        </div>
        <SignInForm />
      </main>
      <PageFooter note="Si su número cambió, avise a la oficina de la escuela." />
    </FamilyScreen>
  );
}
