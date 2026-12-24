import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

import { ADMIN_NAV } from "./nav";

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return (
    <StaffShell area="Administración" who="Oficina" nav={ADMIN_NAV} live={actor}>
      {children}
    </StaffShell>
  );
}
