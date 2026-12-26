import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import type { NavItem } from "@/components/shell/staff-nav";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

/** The office's jobs; on a phone the first four are the bottom bar, the rest under «Más». */
const NAV: NavItem[] = [
  { href: "/admin", label: "Pendientes", icon: "controles" },
  { href: "/admin/vinculos", label: "Vínculos", icon: "respuesta" },
  { href: "/admin/envios", label: "Envíos", icon: "envio" },
  { href: "/admin/nomina", label: "Nómina", icon: "estudiante" },
  { href: "/admin/secciones", label: "Secciones y personal", icon: "seccion" },
  { href: "/admin/calendario", label: "Calendario", icon: "calendario" },
  { href: "/admin/importar", label: "Importar", icon: "evidencia" },
  { href: "/admin/textos", label: "Autorizaciones", icon: "revision" },
  { href: "/admin/restricciones", label: "Restricciones", icon: "bienestar" },
  { href: "/admin/solicitudes", label: "Solicitudes", icon: "comunicacion" },
  { href: "/admin/registro", label: "Registro", icon: "hilo" },
  { href: "/admin/anio", label: "Año escolar", icon: "resumen" },
];

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return (
    <StaffShell area="Administración" who="Oficina" nav={NAV} live={actor}>
      {children}
    </StaffShell>
  );
}
