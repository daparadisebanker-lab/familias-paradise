import { STAGE_ATTR, STAGE_LABEL, type Stage } from "@/lib/domain/enums";

/**
 * The three stage worlds (DESIGN_GUIDE §13 «Etapas: tres mundos»). Each stage is a distinct
 * programme with its own nature; its world is entered deliberately and is scoped to one DOM
 * subtree (`StageScope`). This file is the written identity in data: what the stage is, how
 * its world looks (the CSS lives in stage-worlds.css, keyed by `data-stage-world`), and the
 * inflection its icons take. Copy is Spanish (es-PE), «usted»; names exactly as the school
 * writes them. Nothing here is a figure or a claim about the school.
 */

export type StageAttr = (typeof STAGE_ATTR)[Stage];

/** Where a world is shown: a family world, a door into it, or the staff frame. */
export type WorldVariant = "familia" | "puerta" | "personal";

/** The surface a world stands on: light worlds keep night ink; the night world inverts. */
export type WorldSurface = "light" | "night";

export interface StageIdentity {
  stage: Stage;
  attr: StageAttr;
  /** The programme's name, exactly: Early Years · Global Primary · Global Secondary. */
  label: string;
  ages: string;
  /** The official logo (public/brand/etapas), never redrawn or recoloured. */
  logo: { src: string; alt: string; width: number; height: number };
  /** The world's name in two words: what the stage is about. */
  nature: string;
  /** One sentence a family reads in the world's threshold. */
  line: string;
  /** Who speaks in this stage (DESIGN_GUIDE §5, «Variants by stage»). */
  voice: string;
  surface: WorldSurface;
  /** The five dimensions of the identity, in a few words each (for the guide and gallery). */
  traits: { surface: string; shape: string; rhythm: string; type: string; motion: string };
}

export const STAGE_WORLDS: Record<Stage, StageIdentity> = {
  early_years: {
    stage: "early_years",
    attr: "early-years",
    label: STAGE_LABEL.early_years,
    ages: "3 a 5 años",
    // public/brand/etapas/early-years-logo.svg viewBox 2892.7 × 4671.7
    logo: {
      src: "/brand/etapas/early-years-logo.svg",
      alt: "Paradise Early Years",
      width: 2893,
      height: 4672,
    },
    nature: "Jugar y descubrir",
    line: "Aprende con el cuerpo y los sentidos. Su voz le llega a través de su maestra.",
    voice: "La maestra arma el Momento; la voz del niño llega grabada y en sus dibujos.",
    surface: "light",
    traits: {
      surface: "Campo de jade claro; paneles llenos de jade y de papel.",
      shape: "El escalón de la marca, grande y lleno. Íconos redondos y llenos.",
      rhythm: "Pocas cosas, grandes, con aire. Una a la vez.",
      type: "La voz (serif) grande; frases cortas.",
      motion: "Se asienta: aparece y se acomoda, sin desplazarse.",
    },
  },
  global_primary: {
    stage: "global_primary",
    attr: "global-primary",
    label: STAGE_LABEL.global_primary,
    ages: "6 a 11 años",
    // public/brand/etapas/global-primary-logo.svg viewBox 2864.2 × 4820.6
    logo: {
      src: "/brand/etapas/global-primary-logo.svg",
      alt: "Paradise Global Primary",
      width: 2864,
      height: 4821,
    },
    nature: "Hacer y leer",
    line: "Lee, construye y presenta lo que investigó. Su tutora escribe; su hijo añade su frase.",
    voice: "La tutora escribe el Momento y el niño añade su propia frase.",
    surface: "light",
    traits: {
      surface: "Papel con módulos rosados; el rojo solo en bloques y marcas.",
      shape: "Módulos que encajan en una retícula de 8; el escalón como pieza.",
      rhythm: "Piezas en fila, de a dos y de a tres, como un tablero de trabajo.",
      type: "Interfaz firme; la frase del niño en cursiva.",
      motion: "Se apila: las piezas suben una tras otra.",
    },
  },
  global_secondary: {
    stage: "global_secondary",
    attr: "global-secondary",
    label: STAGE_LABEL.global_secondary,
    ages: "12 a 16 años",
    // public/brand/etapas/global-secondary-logo.svg viewBox 3513.8 × 4813.5
    logo: {
      src: "/brand/etapas/global-secondary-logo.svg",
      alt: "Paradise Global Secondary",
      width: 3514,
      height: 4814,
    },
    nature: "Escribir y decidir",
    line: "Escribe su propio Momento y prepara sus decisiones con Paradise Ascend.",
    voice: "El estudiante escribe; su tutor añade una línea.",
    surface: "night",
    traits: {
      surface: "Noche, con hojas claras donde escribe; el amarillo, en líneas y marcas.",
      shape: "El escalón trazado con una línea fina. Íconos lineales y precisos.",
      rhythm: "Columnas, registro y texto. Más denso, como un cuaderno.",
      type: "El registro (mono) más presente; su texto entero, en la voz.",
      motion: "Se traza: una línea fina recorre el umbral y el texto aparece.",
    },
  },
};

export const WORLD_BY_ATTR: Record<StageAttr, StageIdentity> = {
  "early-years": STAGE_WORLDS.early_years,
  "global-primary": STAGE_WORLDS.global_primary,
  "global-secondary": STAGE_WORLDS.global_secondary,
};

export function worldOf(stage: Stage): StageIdentity {
  return STAGE_WORLDS[stage];
}
