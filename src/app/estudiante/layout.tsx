import type { ReactNode } from "react";

import { FamilyScreen, TopBar } from "@/components/ui";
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
      <TopBar right="Estudiante" />
      <StudentNav mapaLabel="Mapa Personal" />
      {children}
    </FamilyScreen>
  );
}
