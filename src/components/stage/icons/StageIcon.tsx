import type { Stage } from "@/lib/domain/enums";

import { cn } from "../../ui/cn";
import { DRAWINGS, type StageIconName } from "./drawings";
import { makeKit, type InflectionKey } from "./kit";

export type { StageIconName } from "./drawings";

const INFLECTION: Record<Stage | "host", InflectionKey> = {
  early_years: "ey",
  global_primary: "gp",
  global_secondary: "gs",
  host: "host",
};

/** Spanish names, as families and staff read them (the gallery and titles use these). */
export const STAGE_ICON_LABEL: Record<StageIconName, string> = {
  bienestar: "Bienestar",
  aprendizajes: "Aprendizajes",
  mapa: "Mapa Personal",
  futuro: "Futuro",
  comunicacion: "Comunicación",
  resumen: "Resumen del bimestre",
  ruta: "Ruta de familias",
  comunidad: "Comunidad",
  momento: "Momento",
  hilo: "Hilo",
  calendario: "Calendario",
  asistencia: "Asistencia",
  evidencia: "Evidencia",
  aviso: "Aviso",
  respuesta: "Respuesta",
  captura: "Captura",
  borrador: "Borrador",
  controles: "Controles",
  revision: "Revisión y aprobación",
  respuestas: "Respuestas de familias",
  telar: "El telar",
  seccion: "Mi sección",
  estudiante: "Estudiante",
  resultado: "Resultado del bimestre",
  ascend: "Paradise Ascend",
  tela: "Dirección · la tela",
  envio: "Envío del viernes",
  semana: "La semana",
  silabo: "Sílabos",
};

/** The icon groups, in gallery order. */
export const STAGE_ICON_GROUPS: { title: string; names: StageIconName[] }[] = [
  {
    title: "Los ocho espacios",
    names: [
      "bienestar",
      "aprendizajes",
      "mapa",
      "futuro",
      "comunicacion",
      "resumen",
      "ruta",
      "comunidad",
    ],
  },
  {
    title: "Las piezas de un espacio",
    names: ["momento", "hilo", "calendario", "asistencia", "evidencia", "aviso", "respuesta"],
  },
  {
    title: "Docentes",
    names: [
      "captura",
      "borrador",
      "controles",
      "revision",
      "respuestas",
      "telar",
      "seccion",
      "estudiante",
      "resultado",
      "ascend",
      "tela",
      "envio",
      "semana",
      "silabo",
    ],
  },
];

export const STAGE_ICON_NAMES = Object.keys(DRAWINGS) as StageIconName[];

/**
 * A stage icon: one drawing of the shared set, in the inflection of `stage` (Early Years
 * round and full, Global Primary constructed, Global Secondary linear). Paint is
 * currentColor. Decorative by default (`aria-hidden`): the control or row around it carries
 * the words. Pass `title` only when the icon stands alone and must be named; it then has
 * role="img" and that name. Legible from 20 px; drawn for 20 and 48 px.
 */
export function StageIcon({
  name,
  stage,
  size = 24,
  title,
  className,
}: {
  name: StageIconName;
  /** The stage whose inflection draws it, or `host` (neutral, for host chrome). */
  stage: Stage | "host";
  /** Side in px (default 24). Strokes keep their weight per stage at any size. */
  size?: number;
  /** Accessible name; without it the icon is decorative. */
  title?: string;
  className?: string;
}) {
  // No ids anywhere (no masks, no aria-labelledby): a server-rendered icon may be sent twice.
  const kit = makeKit(INFLECTION[stage], size);
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      focusable="false"
      data-icon={name}
      data-inflection={kit.inflection}
      className={cn("block shrink-0 overflow-visible", className)}
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true as const })}
    >
      {title ? <title>{title}</title> : null}
      {DRAWINGS[name](kit)}
    </svg>
  );
}
