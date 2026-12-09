import type { ReactNode } from "react";

import { FamilyScreen, SkipLink, TopBar } from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";

import { StudentNav } from "./StudentNav";

/**
 * Students sign in only in Global Secondary (E9-04), so the stage colour is fixed here.
 * The pages read everything as the student (withActor); the layout only guards the area.
 */
export default async function StudentLayout({ children }: { children: ReactNode }) {
  await requireStudent();
  return (
    <FamilyScreen stage="global-secondary">
      <SkipLink />
      <TopBar right="Estudiante" />
      <StudentNav mapaLabel="Mapa Personal" />
      <div id="contenido" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {children}
      </div>
    </FamilyScreen>
  );
}
