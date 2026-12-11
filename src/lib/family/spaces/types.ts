import type { PdpQuestion, Stage } from "@/lib/domain/enums";

/**
 * The family «espacios» (owner's brief §2–§3; docs/DESIGN_GUIDE.md «Espacios y paneles»).
 * Eight spaces, each named by what it gives the family, each a panel on Inicio and a page of
 * its own. Pure types and constants: safe in client components and in the gallery.
 */
export const SPACE_KEYS = [
  "bienestar",
  "aprendizajes",
  "mapa",
  "futuro",
  "comunicacion",
  "resumen",
  "ruta",
  "comunidad",
] as const;
export type SpaceKey = (typeof SPACE_KEYS)[number];

/** How a family reads each space's name. Never «herramientas»; collectively, «espacios». */
export const SPACE_NAME: Record<SpaceKey, string> = {
  bienestar: "Bienestar",
  aprendizajes: "Aprendizajes",
  mapa: "Mapa Personal",
  futuro: "Futuro",
  comunicacion: "Comunicación",
  resumen: "Resumen del bimestre",
  ruta: "Ruta de familias",
  comunidad: "Comunidad",
};

/** The name of a space for one child: the Mapa Personal is «Mi camino» in Early Years. */
export function spaceName(key: SpaceKey, stage: Stage): string {
  if (key === "mapa" && stage === "early_years") return "Mi camino";
  return SPACE_NAME[key];
}

/** What each space gives, in one line (the spaces nav, the gallery). */
export const SPACE_PROMISE: Record<SpaceKey, string> = {
  bienestar: "Cómo está cada día",
  aprendizajes: "Lo que ya puede hacer",
  mapa: "Las metas que comparte",
  futuro: "Paradise Ascend",
  comunicacion: "Su conversación con la tutoría",
  resumen: "El bimestre, en registros",
  ruta: "Lo que usted puede hacer",
  comunidad: "Actividades y avisos",
};

/**
 * The surface of each panel: paper, night or the child's stage tint. The order is a
 * three-step rhythm (stage · paper · night) so no two panels that touch share a surface,
 * in one column (phone) or in two (from 768 px): a diagonal weave across the grid.
 */
export type SpaceSurface = "stage" | "paper" | "night";
export const SPACE_SURFACE: Record<SpaceKey, SpaceSurface> = {
  bienestar: "stage",
  aprendizajes: "paper",
  mapa: "night",
  futuro: "stage",
  comunicacion: "paper",
  resumen: "night",
  ruta: "stage",
  comunidad: "paper",
};

/** Where a panel leads. Futuro opens Paradise Ascend in Global Secondary only. */
export function spaceHref(key: SpaceKey, studentId: string, stage: Stage): string {
  switch (key) {
    case "bienestar":
      return `/bienestar/${studentId}`;
    case "aprendizajes":
      return `/aprendizajes/${studentId}`;
    case "mapa":
      return `/mapa/${studentId}`;
    case "futuro":
      return stage === "global_secondary" ? `/ascend/${studentId}` : `/futuro/${studentId}`;
    case "resumen":
      return `/resumen/${studentId}`;
    case "comunicacion":
      return `/comunicacion?hijo=${studentId}`;
    case "ruta":
      return `/ruta?hijo=${studentId}`;
    case "comunidad":
      return `/comunidad?hijo=${studentId}`;
  }
}

/**
 * The visible state of a panel. Told by a shape and a word, never by colour alone:
 *   nuevo       a filled square      «Nuevo desde el lunes»
 *   pendiente   an outlined square   «Pendiente de su respuesta»
 *   por_venir   a dotted square      «Por venir en junio», «Llega en Global Secondary»
 *   en_curso    a half-filled square «Semana 3 de 10»
 *   al_dia      a short rule         «Al día»
 *   sin_registros  a dashed rule     «Todavía sin registros»
 */
export const SPACE_STATE_KINDS = [
  "nuevo",
  "pendiente",
  "por_venir",
  "en_curso",
  "al_dia",
  "sin_registros",
] as const;
export type SpaceStateKind = (typeof SPACE_STATE_KINDS)[number];

export interface SpaceState {
  kind: SpaceStateKind;
  label: string;
}

/** A school day of the month, as the Bienestar panel draws it. */
export type DayMark =
  "presente" | "tardanza" | "falta" | "sin_registro" | "por_venir" | "sin_clase";

/**
 * The lead figure of a panel: hand-built marks, decorative (the sentence carries the words).
 * Each kind is drawn by `SpaceFigure` (src/components/espacios/SpaceFigures.tsx).
 */
export type SpaceFigure =
  /** Bienestar: the month's school days, Monday to Friday, one mark per day. */
  | { kind: "asistencia"; weeks: (DayMark | null)[][] }
  /** Aprendizajes: one column per subject, one knot per evidence this bimester (capped). */
  | { kind: "evidencias"; columns: { n: number; fresh: number }[]; cap: number }
  /** Mapa Personal: the four questions as lanes; a shared goal is a solid line on its lane. */
  | {
      kind: "metas";
      /** `marks`: where each Momento that spoke of the goal sits in the year, 0–1. */
      lanes: { question: PdpQuestion; shared: boolean; marks: number[] }[];
      /** Where today sits in the year, 0–1 (null outside it). */
      today: number | null;
    }
  /** Futuro: the four stages of Paradise Ascend as steps (done, now, to come). */
  | {
      kind: "ascend";
      steps: { label: string; state: "hecho" | "actual" | "pendiente" }[];
      active: boolean;
    }
  /** Comunicación: the last weeks: a knot when the Momento came, a house when you replied. */
  | {
      kind: "conversacion";
      weeks: { week: number; momento: boolean; replied: boolean; read: boolean }[];
    }
  /** Resumen: the four bimesters; the one in course filled by its weeks so far. */
  | {
      kind: "bimestres";
      bimesters: { roman: string; state: "hecho" | "en_curso" | "por_venir"; fill: number }[];
    }
  /** Ruta de familias: the school year's months, this one marked. */
  | { kind: "meses"; months: { label: string; state: "hecho" | "ahora" | "por_venir" }[] }
  /** Comunidad: the next date as a leaf, or the year's undated activities as marks. */
  | { kind: "fecha"; date: string | null; activities: number };

/** Everything a panel shows. Built on the server from rows read as the guardian. */
export interface SpacePanelData {
  key: SpaceKey;
  /** The name as this child's family reads it («Mi camino» in Early Years). */
  name: string;
  href: string;
  state: SpaceState;
  /** One live sentence about this child, from real rows. */
  sentence: string;
  /** Where the sentence comes from and when: «Registro de asistencia · jue 27 may». */
  source: string;
  figure: SpaceFigure;
}

/** The panel of a space whose loader failed: said plainly, still a way in. */
export function unavailablePanel(
  key: SpaceKey,
  child: { id: string; stage: Stage },
): SpacePanelData {
  return {
    key,
    name: spaceName(key, child.stage),
    href: spaceHref(key, child.id, child.stage),
    state: { kind: "sin_registros", label: "No disponible ahora" },
    sentence: "No pudimos leer este espacio en este momento.",
    source: "Intente de nuevo en unos minutos",
    figure: emptyFigure(key),
  };
}

/** A figure with nothing in it (no records yet, or the loading skeleton's shape). */
export function emptyFigure(key: SpaceKey): SpaceFigure {
  switch (key) {
    case "bienestar":
      return { kind: "asistencia", weeks: [] };
    case "aprendizajes":
      return { kind: "evidencias", columns: [], cap: 6 };
    case "mapa":
      return {
        kind: "metas",
        lanes: (["ser", "oficio", "caracter", "contribucion"] as const).map((question) => ({
          question,
          shared: false,
          marks: [],
        })),
        today: null,
      };
    case "futuro":
      return { kind: "ascend", steps: [], active: false };
    case "comunicacion":
      return { kind: "conversacion", weeks: [] };
    case "resumen":
      return { kind: "bimestres", bimesters: [] };
    case "ruta":
      return { kind: "meses", months: [] };
    case "comunidad":
      return { kind: "fecha", date: null, activities: 0 };
  }
}
