import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import { staffNav } from "@/components/shell/staff-nav";
import { STAFF_METADATA, STAFF_TEAM } from "@/lib/brand";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = STAFF_METADATA;

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.coordinacion);
  return (
    <StaffShell area={STAFF_TEAM[actor.role]} nav={staffNav(actor.role)} width="full" live={actor}>
      {children}
    </StaffShell>
  );
}
