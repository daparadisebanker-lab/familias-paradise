import type { ReactNode } from "react";

import { FamilyScreen, TopBar } from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";

export default async function StudentLayout({ children }: { children: ReactNode }) {
  await requireStudent();
  return (
    <FamilyScreen stage="global-secondary">
      <TopBar />
      {children}
    </FamilyScreen>
  );
}
