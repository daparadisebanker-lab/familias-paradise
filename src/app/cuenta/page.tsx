import { Placeholder } from "@/components/shell/Placeholder";
import { Button, FamilyScreen, TopBar } from "@/components/ui";
import { getActor } from "@/lib/auth/guards";
import { redirect } from "next/navigation";

import { signOut } from "./actions";

export const metadata = { title: "Cuenta" };

/** Account (any signed-in person): sign out now; privacy and consents later (F10). */
export default async function AccountPage() {
  const actor = await getActor();
  if (actor.kind === "anonymous") redirect("/entrar");
  return (
    <FamilyScreen>
      <TopBar />
      <Placeholder title="Su cuenta y su privacidad." tickets="E1-07 · E1-08 · F10" />
      <form action={signOut} className="px-6">
        <Button type="submit" variant="secondary" className="w-full">
          Cerrar sesión
        </Button>
      </form>
    </FamilyScreen>
  );
}
