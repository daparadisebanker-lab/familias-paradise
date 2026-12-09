import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export default async function TeacherLayout({ children }: { children: ReactNode }) {
  await requireStaff(AREA_ROLES.docente);
  return (
    <StaffShell
      area="Docentes"
      who="Docente"
      nav={[
        { href: "/docente/captura", label: "Captura" },
        { href: "/docente/revision", label: "Revisión del viernes" },
        { href: "/docente/respuestas", label: "Respuestas" },
        { href: "/docente/panel", label: "Mi sección" },
      ]}
    >
      {children}
    </StaffShell>
  );
}
