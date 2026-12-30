import type { ReactNode } from "react";

import { ADMIN_NAV } from "@/app/admin/nav";
import { StaffShell } from "@/components/shell/StaffShell";
import { staffNav } from "@/components/shell/staff-nav";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAFF_METADATA, STAFF_TEAM } from "@/lib/brand";

export const metadata = STAFF_METADATA;

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.admision);
  const nav = actor.role === "admin" ? ADMIN_NAV : staffNav(actor.role);
  return (
    <StaffShell area={STAFF_TEAM[actor.role]} nav={nav} width="full" live={actor}>
      {children}
    </StaffShell>
  );
}
