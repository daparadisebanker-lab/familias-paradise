import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import { staffNav } from "@/components/shell/staff-nav";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.direccion);
  return (
    <StaffShell area="Dirección" who="Dirección" nav={staffNav("direccion", actor.role)}>
      {children}
    </StaffShell>
  );
}
