import type { StageIconName } from "@/components/stage/icons/StageIcon";
import type { StaffRole } from "@/lib/db";

export interface NavItem {
  href: string;
  label: string;
  /** The label in the phone's bottom bar, where room is short («Revisión»). */
  short?: string;
  /** The item's icon, drawn in the neutral (host) inflection: the nav belongs to no stage. */
  icon?: StageIconName;
  /** The heading it stands under in the rail and in «Más» (SW-02): consecutive items share it. */
  group?: string;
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
  { href: "/docente", label: "La semana", short: "Semana", icon: "semana", group: "La semana" },
  { href: "/docente/asistencia", label: "Asistencia", icon: "asistencia", group: "La semana" },
  { href: "/docente/captura", label: "Captura", icon: "captura", group: "La semana" },
  {
    href: "/docente/revision",
    label: "Revisión del viernes",
    short: "Revisión",
    icon: "revision",
    group: "La semana",
  },
  { href: "/docente/mensajes", label: "Mensajes", icon: "comunicacion", group: "Las familias" },
  { href: "/docente/respuestas", label: "Respuestas", icon: "respuestas", group: "Las familias" },
  { href: "/docente/avisos", label: "Avisos", icon: "aviso", group: "Las familias" },
  { href: "/docente/agenda", label: "Agenda", icon: "calendario", group: "La sección" },
  { href: "/docente/horario", label: "Horario", icon: "resumen", group: "La sección" },
  { href: "/docente/aprendizajes", label: "Aprendizajes", icon: "evidencia", group: "La sección" },
  {
    href: "/docente/panel",
    label: "Mi sección",
    icon: "telar",
    group: "La sección",
    also: ["/docente/estudiante", "/docente/ascend"],
  },
  {
    href: "/docente/estudiantes",
    label: "Estudiantes que escriben",
    short: "Estudiantes",
    icon: "estudiante",
    group: "La sección",
  },
];
const DIRECCION: NavItem[] = [
  { href: "/direccion", label: "Dirección", icon: "tela", group: "El colegio" },
  { href: "/direccion/comunicados", label: "Comunicados", icon: "envio", group: "El colegio" },
];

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

/** Remembers the rail on this device: «corta» (icons) or «larga» (names). */
export const RAIL_COOKIE = "fp_riel";
