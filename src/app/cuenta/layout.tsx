import type { ReactNode } from "react";

import { FamilyNav } from "@/app/(familia)/_components/FamilyNav";
import { getActor } from "@/lib/auth/guards";

/**
 * «Cuenta» is shared by families and staff, so it stands outside the family area; a guardian
 * keeps the same dock here. It only shows the way: every page checks the person itself.
 */
export default async function AccountLayout({ children }: { children: ReactNode }) {
  const actor = await getActor();
  return (
    <>
      {children}
      {actor.kind === "guardian" ? <FamilyNav /> : null}
    </>
  );
}
