import type { StaffRole } from "@/lib/db";

export interface NavItem {
  href: string;
  label: string;
  /** Other path prefixes that belong to this item (a student's year belongs to «Mi sección»). */
  also?: readonly string[];
}

/**
 * Every staff page, in one place, so no screen is reachable only by typing its URL. Each
 * area's layout passes the person's role; a coordinator also gets the other area they use.
 * The pages themselves still check the role (requireStaff): this list only shows the way.
 */
const DOCENTE: NavItem[] = [
  { href: "/docente/captura", label: "Captura" },
  { href: "/docente/revision", label: "Revisión del viernes" },
  { href: "/docente/respuestas", label: "Respuestas" },
  { href: "/docente/asistencia", label: "Asistencia" },
  { href: "/docente/aprendizajes", label: "Aprendizajes" },
  { href: "/docente/avisos", label: "Avisos" },
  { href: "/docente/panel", label: "Mi sección", also: ["/docente/estudiante", "/docente/ascend"] },
  { href: "/docente/estudiantes", label: "Estudiantes que escriben" },
];
const DIRECCION: NavItem[] = [{ href: "/direccion", label: "Dirección" }];

export function staffNav(area: "docente" | "direccion", role: StaffRole): NavItem[] {
  if (area === "docente") return role === "coordinator" ? [...DOCENTE, ...DIRECCION] : DOCENTE;
  return role === "coordinator" ? [...DIRECCION, ...DOCENTE] : DIRECCION;
}
