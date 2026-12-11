import type { StageDoorProps } from "@/components/stage";
import type { StageIconName } from "@/components/stage";
import type { Stage } from "@/lib/domain/enums";
import type { ThreadKnot } from "@/lib/viz";

import { MATEO, THIAGO, TODAY, VALENTINA } from "../figuras/fixtures";
import { HOLIDAY_WEEK } from "@/seed/data";

const DAYS = ["L", "M", "M", "J", "V"];

/** The weeks so far, a module per week (the GP door's figure), from a child's knots. */
function weeksSoFar(knots: ThreadKnot[]) {
  const delivered = new Set(knots.map((k) => k.week));
  return Array.from({ length: TODAY }, (_, i) => i + 1).map((n) => ({
    number: n,
    state:
      n === HOLIDAY_WEEK.number
        ? ("feriado" as const)
        : delivered.has(n)
          ? ("momento" as const)
          : ("sin" as const),
  }));
}

/**
 * Fictional samples for /dev/galeria/etapas (demo mode only). The familia Quispe Torres of the
 * seed: Thiago (Early Years, Sala de 4 años), Valentina (Global Primary, 4.º B) and Mateo
 * (Global Secondary, 3.º A). Their moments are the seed's own words; every live line and state
 * is a sample of what a real row says (phase B reads them from the database). Labelled
 * «Datos ficticios» wherever they show.
 */

export type GallerySlug = "early-years" | "global-primary" | "global-secondary";

export const SLUG_STAGE: Record<GallerySlug, Stage> = {
  "early-years": "early_years",
  "global-primary": "global_primary",
  "global-secondary": "global_secondary",
};

const worldHref = (slug: GallerySlug, child: string) => `/dev/galeria/etapas/${slug}?hijo=${child}`;

export const THIAGO_DOOR: StageDoorProps = {
  stage: "early_years",
  childId: "thiago",
  href: worldHref("early-years", "thiago"),
  name: "Thiago",
  section: "Sala de 4 años",
  line: { text: "Vino los cinco días de esta semana.", source: "Asistencia · Sem 12 · 17–21 may" },
  momento: { state: "nuevo", text: "Momento de esta semana: llegó el vie 21 may" },
  figure: {
    kind: "dias",
    days: DAYS.map((label) => ({ label, state: "presente" as const })),
    caption: "Esta semana · vino 5 de 5 días",
  },
};

export const VALENTINA_DOOR: StageDoorProps = {
  stage: "global_primary",
  childId: "valentina",
  href: worldHref("global-primary", "valentina"),
  name: "Valentina",
  section: "4.º B",
  line: {
    text: "Nueva evidencia en Comunicación: leyó en voz alta su texto y defendió su idea.",
    source: "Evidencia · Mié 19 may",
  },
  momento: { state: "visto", text: "Momento de esta semana: ya lo vieron" },
  figure: {
    kind: "momentos",
    weeks: weeksSoFar(VALENTINA),
    caption: `${VALENTINA.length} Momentos este año`,
  },
};

export const MATEO_DOOR: StageDoorProps = {
  stage: "global_secondary",
  childId: "mateo",
  href: worldHref("global-secondary", "mateo"),
  name: "Mateo",
  section: "3.º A",
  line: {
    text: "Terminó su primer CV en Paradise Ascend: Explora.",
    source: "Paradise Ascend · Jue 20 may",
  },
  momento: { state: "en_camino", text: "Su Momento llega el viernes a las 4:00 p. m." },
  figure: { kind: "ascend", step: 0, caption: "Paradise Ascend · 3.º" },
};

/** A second child in the same stage (fictional, not in the seed): two Global Primary doors. */
export const INES_DOOR: StageDoorProps = {
  stage: "global_primary",
  childId: "ines",
  href: worldHref("global-primary", "ines"),
  name: "Inés",
  section: "1.º A",
  line: { text: "Vino los cinco días de esta semana.", source: "Asistencia · Sem 12 · 17–21 may" },
  momento: {
    state: "sin_momento",
    text: "Esta semana no hay Momento de Inés: su tutora no registró uno para compartir.",
  },
  figure: {
    kind: "momentos",
    weeks: weeksSoFar(VALENTINA.filter((k) => k.week % 3 !== 0)),
    caption: `${VALENTINA.filter((k) => k.week % 3 !== 0).length} Momentos este año`,
  },
};

export const FAMILIES: { title: string; note: string; doors: StageDoorProps[] }[] = [
  {
    title: "Tres hijos, tres etapas",
    note: "La familia Quispe Torres del seed: Rosa y Jorge ven tres puertas.",
    doors: [THIAGO_DOOR, VALENTINA_DOOR, MATEO_DOOR],
  },
  {
    title: "Dos hijos",
    note: "Early Years y Global Secondary, lado a lado desde 768 px.",
    doors: [THIAGO_DOOR, MATEO_DOOR],
  },
  {
    title: "Dos hijos en la misma etapa",
    note: "Dos puertas de Global Primary: el mismo mundo, cada una con su nombre y su semana.",
    doors: [VALENTINA_DOOR, INES_DOOR],
  },
  {
    title: "Un hijo",
    note: "Una sola puerta, ancha.",
    doors: [VALENTINA_DOOR],
  },
];

/** The space panels of each world, in the order of the guide's pattern map (§8). */
export interface SpaceSample {
  icon: StageIconName;
  title: string;
  line: string;
  state: string;
}

export interface WorldSample {
  childId: string;
  name: string;
  section: string;
  knots: ThreadKnot[];
  momento: { moment: string; words?: string; wordsBy: string; signature: string; question: string };
  spaces: SpaceSample[];
  staff: {
    section: string;
    role: string;
    counts: { icon: StageIconName; text: string }[];
    rows: { icon: StageIconName; who: string; what: string; state: string; action?: string }[];
  };
}

export const WORLDS: Record<GallerySlug, WorldSample> = {
  "early-years": {
    childId: "thiago",
    name: "Thiago",
    section: "Sala de 4 años",
    knots: THIAGO,
    momento: {
      moment: "Dibujó su frijol con raíces y dijo que «las raíces toman la agüita».",
      words: "La mía ya tomó agüita. Las otras también tenían sed.",
      wordsBy: "Thiago, 4 años · grabado por su maestra",
      signature: "Miss Carla V., su maestra · Vie 21 may",
      question: "Pídale que le cuente cómo crece su frijol.",
    },
    spaces: [
      {
        icon: "bienestar",
        title: "Bienestar",
        line: "Llegó tranquilo y se despidió en la puerta sin llorar.",
        state: "Al día",
      },
      {
        icon: "aprendizajes",
        title: "Aprendizajes",
        line: "Cuenta hasta 15 y ordena por tamaño.",
        state: "Nueva evidencia",
      },
      {
        icon: "mapa",
        title: "Mi camino",
        line: "Su meta: ponerse los zapatos solo.",
        state: "II bimestre",
      },
      {
        icon: "comunicacion",
        title: "Comunicación",
        line: "Su maestra le respondió ayer.",
        state: "Sin pendientes",
      },
      {
        icon: "resumen",
        title: "Resumen del bimestre",
        line: "Tres cosas que cambiaron, con su evidencia.",
        state: "Fecha de ejemplo",
      },
      {
        icon: "ruta",
        title: "Ruta de familias",
        line: "Este mes: leer un cuento antes de dormir.",
        state: "Por probar",
      },
      {
        icon: "comunidad",
        title: "Comunidad",
        line: "Science Festival y Exposición de Talentos, este año.",
        state: "Sin fecha aún",
      },
    ],
    staff: {
      section: "Sala de 4 años",
      role: "Su sección · Sem 12 · 17–21 may",
      counts: [
        { icon: "captura", text: "14 de 15 capturados" },
        { icon: "revision", text: "11 aprobados" },
      ],
      rows: [
        {
          icon: "captura",
          who: "Thiago",
          what: "Audio de 0:14 y un dibujo: el frijol con raíces.",
          state: "Capturado · mar 18",
        },
        {
          icon: "controles",
          who: "Thiago",
          what: "Los tres controles pasan: un hecho, una fecha, ningún otro niño.",
          state: "3 de 3",
        },
        {
          icon: "envio",
          who: "Thiago",
          what: "«Dibujó su frijol con raíces y dijo que las raíces toman la agüita.»",
          state: "Sale vie 21 · 4:00 p. m.",
          action: "Aprobado",
        },
      ],
    },
  },
  "global-primary": {
    childId: "valentina",
    name: "Valentina",
    section: "4.º B",
    knots: VALENTINA,
    momento: {
      moment: "Leyó en voz alta su texto y defendió su idea.",
      words: "Me puse nerviosa. Pero cuando vi que entendían el gráfico, se me pasó.",
      wordsBy: "Valentina, 9 años · ella eligió compartirlo",
      signature: "Prof. Lucía M., su tutora · Vie 21 may",
      question: "¿Qué te preguntaron tus compañeros?",
    },
    spaces: [
      {
        icon: "bienestar",
        title: "Bienestar",
        line: "Vino los cinco días. Su tutora la ve concentrada en las mañanas.",
        state: "Al día",
      },
      {
        icon: "aprendizajes",
        title: "Aprendizajes",
        line: "Comunicación: escribe textos que defienden una idea con razones.",
        state: "Nueva evidencia",
      },
      {
        icon: "mapa",
        title: "Mapa Personal",
        line: "Su meta del bimestre: hablar en voz alta ante la clase.",
        state: "II bimestre",
      },
      {
        icon: "comunicacion",
        title: "Comunicación",
        line: "Una conversación abierta con su tutora; respuesta en 24 horas.",
        state: "1 abierta",
      },
      {
        icon: "resumen",
        title: "Resumen del bimestre",
        line: "Tres cosas que cambiaron, con su evidencia.",
        state: "Fecha de ejemplo",
      },
      {
        icon: "ruta",
        title: "Ruta de familias",
        line: "Este mes: que ella le explique una tarea a usted.",
        state: "Por probar",
      },
      {
        icon: "comunidad",
        title: "Comunidad",
        line: "Spelling Bee Competition y Feria EUREKA, este año.",
        state: "Sin fecha aún",
      },
    ],
    staff: {
      section: "4.º B",
      role: "Su sección · Sem 12 · 17–21 may",
      counts: [
        { icon: "borrador", text: "4 borradores" },
        { icon: "revision", text: "12 de 18 listos" },
        { icon: "respuestas", text: "3 respuestas" },
      ],
      rows: [
        {
          icon: "borrador",
          who: "Valentina",
          what: "«Leyó en voz alta su texto y defendió su idea.» Añadió su frase.",
          state: "Borrador · jue 20",
        },
        {
          icon: "controles",
          who: "Valentina",
          what: "Un hecho visto, una fecha, ningún otro estudiante nombrado.",
          state: "3 de 3",
        },
        {
          icon: "revision",
          who: "Valentina",
          what: "La tutora lee el texto exacto que recibirá la familia.",
          state: "Por aprobar",
          action: "Aprobar",
        },
      ],
    },
  },
  "global-secondary": {
    childId: "mateo",
    name: "Mateo",
    section: "3.º A",
    knots: MATEO,
    momento: {
      moment:
        "Terminé mi primer CV. Me costó más la parte de «lo que sé hacer» que la de estudios.",
      wordsBy: "Lo escribió Mateo",
      signature: "Prof. Diego R., su tutor, añadió: «Lo trabajó solo en tutoría.»",
      question: "¿Qué pusiste en «lo que sé hacer»?",
    },
    spaces: [
      {
        icon: "bienestar",
        title: "Bienestar",
        line: "Vino los cinco días.",
        state: "Al día",
      },
      {
        icon: "aprendizajes",
        title: "Aprendizajes",
        line: "Ciencias: diseña un prototipo para proteger la fauna local.",
        state: "Nueva evidencia",
      },
      {
        icon: "mapa",
        title: "Mapa Personal",
        line: "«Decidir yo mi lugar de estudio.»",
        state: "Lo escribió él",
      },
      {
        icon: "futuro",
        title: "Futuro",
        line: "Paradise Ascend · Explora: su primera lista de profesiones.",
        state: "3.º · Explora",
      },
      {
        icon: "comunicacion",
        title: "Comunicación",
        line: "Sin conversaciones abiertas.",
        state: "Sin pendientes",
      },
      {
        icon: "resumen",
        title: "Resumen del bimestre",
        line: "Tres cosas que cambiaron, con su evidencia.",
        state: "Fecha de ejemplo",
      },
      {
        icon: "ruta",
        title: "Ruta de familias",
        line: "Este mes: una pregunta, no un interrogatorio.",
        state: "Por probar",
      },
      {
        icon: "comunidad",
        title: "Comunidad",
        line: "Global Issues Debates y Model United Nations (MUN), este año.",
        state: "Sin fecha aún",
      },
    ],
    staff: {
      section: "3.º A",
      role: "Su sección · Sem 12 · 17–21 may",
      counts: [
        { icon: "borrador", text: "9 escritos por sus estudiantes" },
        { icon: "revision", text: "7 de 16 listos" },
      ],
      rows: [
        {
          icon: "borrador",
          who: "Mateo",
          what: "Lo escribió él: «Terminé mi primer CV…»",
          state: "Escrito · jue 20",
        },
        {
          icon: "controles",
          who: "Mateo",
          what: "Su texto pasa los tres controles. Usted añade una línea.",
          state: "3 de 3",
        },
        {
          icon: "ascend",
          who: "Mateo",
          what: "Paradise Ascend · 3.º, Explora: el CV queda en su plan.",
          state: "Explora",
          action: "Añadir mi línea",
        },
      ],
    },
  },
};
