import type { ReactNode } from "react";

import { DemoBar } from "@/components/live/DemoBar";
import { liveViewOfRequest } from "@/components/live/LiveArea";
import { StaffShell } from "@/components/shell/StaffShell";
import { staffNav } from "@/components/shell/staff-nav";
import { STAFF_METADATA, STAFF_TEAM } from "@/lib/brand";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = STAFF_METADATA;

export default async function TeacherLayout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.docente);
  // The live demo's bar: only in demo mode, only in a window opened as the Docente view.
  const view = await liveViewOfRequest();
  return (
    <>
      {view === "docente" ? <DemoBar view={view} actor={actor} /> : null}
      <StaffShell
        area={STAFF_TEAM[actor.role]}
        nav={staffNav(actor.role)}
        width="full"
        live={actor}
      >
        {children}
      </StaffShell>
    </>
  );
}
