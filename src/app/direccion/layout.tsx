import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireStaff(AREA_ROLES.direccion);
  return (
    <StaffShell area="Dirección" who="Dirección" nav={[{ href: "/direccion", label: "Semana" }]}>
      {children}
    </StaffShell>
  );
}
