import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import type { NavItem } from "@/components/shell/staff-nav";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

/** The office's jobs; on a phone the first four are the bottom bar, the rest under «Más». */
const NAV: NavItem[] = [
  { href: "/admin", label: "Pendientes", icon: "controles", group: "Las familias" },
  { href: "/admin/vinculos", label: "Vínculos", icon: "respuesta", group: "Las familias" },
  { href: "/admin/envios", label: "Envíos", icon: "envio", group: "Las familias" },
  { href: "/admin/comunicados", label: "Comunicados", icon: "aviso", group: "Las familias" },
  { href: "/admin/solicitudes", label: "Solicitudes", icon: "comunicacion", group: "Las familias" },
  { href: "/admin/textos", label: "Autorizaciones", icon: "revision", group: "Las familias" },
  { href: "/admin/nomina", label: "Nómina", icon: "estudiante", group: "El colegio" },
  { href: "/admin/secciones", label: "Secciones y personal", icon: "seccion", group: "El colegio" },
  { href: "/admin/calendario", label: "Calendario", icon: "calendario", group: "El colegio" },
  { href: "/admin/anio", label: "Año escolar", icon: "resumen", group: "El colegio" },
  { href: "/admin/importar", label: "Importar", icon: "evidencia", group: "Los datos" },
  { href: "/admin/registro", label: "Registro", icon: "hilo", group: "Los datos" },
];

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return (
    <StaffShell area="Administración" who="Oficina" nav={NAV} live={actor}>
      {children}
    </StaffShell>
  );
}
