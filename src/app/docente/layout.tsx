import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import { staffNav } from "@/components/shell/staff-nav";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export default async function TeacherLayout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.docente);
  return (
    <StaffShell area="Docentes" who="Docente" nav={staffNav("docente", actor.role)}>
      {children}
    </StaffShell>
  );
}
