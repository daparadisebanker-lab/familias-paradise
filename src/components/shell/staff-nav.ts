import type { StageIconName } from "@/components/stage/icons/StageIcon";
import type { StaffRole } from "@/lib/db";

export interface NavItem {
  href: string;
  label: string;
  /** The label in the phone's bottom bar, where room is short («Revisión»). */
  short?: string;
  /** The item's icon, drawn in the neutral (host) inflection: the nav belongs to no stage. */
  icon?: StageIconName;
  /** Other path prefixes that belong to this item (a student's year belongs to «Mi sección»). */
  also?: readonly string[];
}

/**
 * Every staff page, in one place, so no screen is reachable only by typing its URL. Each
 * area's layout passes the person's role; a coordinator also gets the other area they use.
 * The pages themselves still check the role (requireStaff): this list only shows the way.
 *
 * The teacher's items are in the order the week happens (DESIGN_GUIDE «Portal docente»):
 * the week itself, today's attendance, a moment, Friday's review, the families' replies,
 * then the records and the section. On a phone the first four are the bottom bar and the
 * rest wait under «Más».
 */
const DOCENTE: NavItem[] = [
  { href: "/docente", label: "La semana", short: "Semana", icon: "semana" },
  { href: "/docente/asistencia", label: "Asistencia", icon: "asistencia" },
  { href: "/docente/captura", label: "Captura", icon: "captura" },
  { href: "/docente/revision", label: "Revisión del viernes", short: "Revisión", icon: "revision" },
  { href: "/docente/respuestas", label: "Respuestas", icon: "respuestas" },
  { href: "/docente/aprendizajes", label: "Aprendizajes", icon: "evidencia" },
  { href: "/docente/avisos", label: "Avisos", icon: "aviso" },
  {
    href: "/docente/panel",
    label: "Mi sección",
    icon: "telar",
    also: ["/docente/estudiante", "/docente/ascend"],
  },
  {
    href: "/docente/estudiantes",
    label: "Estudiantes que escriben",
    short: "Estudiantes",
    icon: "estudiante",
  },
];
const DIRECCION: NavItem[] = [{ href: "/direccion", label: "Dirección", icon: "tela" }];

export function staffNav(area: "docente" | "direccion", role: StaffRole): NavItem[] {
  if (area === "docente") return role === "coordinator" ? [...DOCENTE, ...DIRECCION] : DOCENTE;
  return role === "coordinator" ? [...DIRECCION, ...DOCENTE] : DIRECCION;
}

/** How many items stand in the phone's bottom bar before «Más». */
export const PHONE_BAR_ITEMS = 4;

/** A bottom bar on the phone only when there are enough jobs to switch between. */
export function hasPhoneBar(items: readonly NavItem[]): boolean {
  return items.length >= PHONE_BAR_ITEMS;
}
