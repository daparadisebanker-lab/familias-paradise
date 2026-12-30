import type { NavItem } from "@/components/shell/staff-nav";

/** The office's jobs; on a phone the first four are the bottom bar, the rest under «Más». */
export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Pendientes", icon: "controles", group: "Las familias" },
  { href: "/admin/vinculos", label: "Vínculos", icon: "respuesta", group: "Las familias" },
  {
    href: "/admin/datos",
    label: "Datos por revisar",
    short: "Datos",
    icon: "revision",
    group: "Las familias",
  },
  { href: "/admin/envios", label: "Envíos", icon: "envio", group: "Las familias" },
  { href: "/admision", label: "Admisión", icon: "futuro", group: "Las familias" },
  { href: "/admin/comunicados", label: "Comunicados", icon: "aviso", group: "Las familias" },
  {
    href: "/admin/restricciones",
    label: "Restricciones",
    icon: "bienestar",
    group: "Las familias",
  },
  { href: "/admin/solicitudes", label: "Solicitudes", icon: "comunicacion", group: "Las familias" },
  { href: "/admin/textos", label: "Autorizaciones", icon: "revision", group: "Las familias" },
  { href: "/perfil", label: "Estudiantes", icon: "seccion", group: "El colegio" },
  { href: "/admin/nomina", label: "Nómina", icon: "estudiante", group: "El colegio" },
  { href: "/admin/secciones", label: "Secciones y personal", icon: "seccion", group: "El colegio" },
  { href: "/admin/calendario", label: "Calendario", icon: "calendario", group: "El colegio" },
  { href: "/admin/anio", label: "Año escolar", icon: "resumen", group: "El colegio" },
  { href: "/admin/importar", label: "Importar", icon: "evidencia", group: "Los datos" },
  { href: "/admin/registro", label: "Registro", icon: "hilo", group: "Los datos" },
];
