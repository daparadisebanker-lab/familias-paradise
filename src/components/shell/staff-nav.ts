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
 * area's layout passes the person's role, and each team has its own menu.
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
  { href: "/silabos", label: "Sílabos", icon: "silabo", group: "La sección" },
  { href: "/perfil", label: "Estudiantes", icon: "seccion", group: "La sección" },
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
    short: "Escriben",
    icon: "estudiante",
    group: "La sección",
  },
];
const DIRECCION: NavItem[] = [
  { href: "/direccion", label: "Dirección", icon: "tela", group: "El colegio" },
  { href: "/direccion/comunicados", label: "Comunicados", icon: "envio", group: "El colegio" },
  { href: "/admision", label: "Admisión", icon: "futuro", group: "El colegio" },
  { href: "/silabos", label: "Sílabos", icon: "silabo", group: "El colegio" },
  { href: "/perfil", label: "Estudiantes", icon: "seccion", group: "El colegio" },
];

const under = (group: string, hrefs: readonly string[]): NavItem[] =>
  hrefs.map((href) => ({ ...[...DOCENTE, ...DIRECCION].find((i) => i.href === href)!, group }));

/** Coordination starts at what waits for its review; the teacher's and the school's pages follow. */
const COORDINACION: NavItem[] = [
  {
    href: "/coordinacion",
    label: "Por revisar",
    short: "Inicio",
    icon: "controles",
    group: "Coordinación",
  },
  ...under("Coordinación", ["/silabos", "/docente/horario", "/docente/revision"]),
  ...under("Las familias", [
    "/docente/mensajes",
    "/docente/respuestas",
    "/docente/avisos",
    "/direccion/comunicados",
    "/admision",
  ]),
  ...under("El colegio", [
    "/direccion",
    "/perfil",
    "/docente",
    "/docente/agenda",
    "/docente/asistencia",
    "/docente/captura",
    "/docente/aprendizajes",
    "/docente/panel",
    "/docente/estudiantes",
  ]),
];

/** Psychology has its own space: its cases, and the conversations it was invited to. */
const BIENESTAR: NavItem[] = [
  { href: "/bienestar", label: "Casos", icon: "bienestar", group: "Bienestar" },
  ...under("Las familias", ["/docente/mensajes", "/docente/respuestas"]),
  ...under("El colegio", ["/docente/agenda", "/docente/horario", "/silabos"]),
];

/** One menu per person, the same on every page they open. */
export function staffNav(role: StaffRole): NavItem[] {
  if (role === "leadership") return DIRECCION;
  if (role === "coordinator") return COORDINACION;
  if (role === "psychology") return BIENESTAR;
  return DOCENTE;
}

/** How many items stand in the phone's bottom bar before «Más». */
export const PHONE_BAR_ITEMS = 4;

/** A bottom bar on the phone only when there are enough jobs to switch between. */
export function hasPhoneBar(items: readonly NavItem[]): boolean {
  return items.length >= PHONE_BAR_ITEMS;
}

/** Remembers the rail on this device: «corta» (icons) or «larga» (names). */
export const RAIL_COOKIE = "fp_riel";
