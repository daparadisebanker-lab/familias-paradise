import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireStaff(AREA_ROLES.admin);
  return (
    <StaffShell area="Administración" who="Oficina" nav={[{ href: "/admin", label: "Nómina" }]}>
      {children}
    </StaffShell>
  );
}
