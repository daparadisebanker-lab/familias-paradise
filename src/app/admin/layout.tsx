import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

const NAV = [
  { href: "/admin", label: "Pendientes" },
  { href: "/admin/vinculos", label: "Vínculos" },
  { href: "/admin/envios", label: "Envíos" },
  { href: "/admin/nomina", label: "Nómina" },
  { href: "/admin/secciones", label: "Secciones y personal" },
  { href: "/admin/calendario", label: "Calendario" },
  { href: "/admin/importar", label: "Importar" },
  { href: "/admin/textos", label: "Autorizaciones" },
  { href: "/admin/solicitudes", label: "Solicitudes" },
  { href: "/admin/registro", label: "Registro" },
  { href: "/admin/anio", label: "Año escolar" },
];

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return (
    <StaffShell area="Administración" who="Oficina" nav={NAV} live={actor}>
      {children}
    </StaffShell>
  );
}
