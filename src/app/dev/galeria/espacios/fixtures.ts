import {
  emptyFigure,
  SPACE_KEYS,
  unavailablePanel,
  type SpacePanelData,
} from "@/lib/family/spaces/types";
import type { DayMark, SpaceFigure } from "@/lib/family/spaces/types";
import { activitiesFor, activitySourceLine } from "@/lib/calendar/activities";
import { numberWord } from "@/lib/format";

/**
 * Fictional panels for the gallery: every space in every state it can take, with the words
 * the loaders write (src/lib/family/spaces/*). No database: these are hand-written records
 * of «Valentina», a fictional Global Primary student.
 */
const ID = "00000000-0000-4000-8000-000000000001";

const P = (d: DayMark): DayMark => d;
const MAY: (DayMark | null)[][] = [
  [P("presente"), P("presente"), P("presente"), P("presente"), P("presente")],
  [P("presente"), P("tardanza"), P("presente"), P("presente"), P("presente")],
  [P("presente"), P("presente"), P("falta"), P("presente"), P("presente")],
  [P("presente"), P("presente"), P("presente"), P("sin_registro"), P("por_venir")],
  [P("por_venir"), null, null, null, null],
];

/** The same month with every school day so far recorded present. */
const MAY_FULL: (DayMark | null)[][] = MAY.map((week) =>
  week.map((d) => (d === "tardanza" || d === "falta" || d === "sin_registro" ? "presente" : d)),
);

/** The year's activities of a Global Primary 4.º student (undated, decision 3). */
const GP_COUNT = activitiesFor("global_primary", [4]).length;
const GP_ACTIVITIES = numberWord(GP_COUNT, true);

const LANES = (shared: ("ser" | "oficio" | "caracter" | "contribucion")[]): SpaceFigure => ({
  kind: "metas",
  lanes: (["ser", "oficio", "caracter", "contribucion"] as const).map((question) => ({
    question,
    shared: shared.includes(question),
    marks: shared.includes(question) ? [0.05, 0.2, 0.31] : [],
  })),
  today: 0.33,
});

const MONTHS = ["mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

export interface GallerySpace {
  title: string;
  panels: { note: string; panel: SpacePanelData }[];
}

const base = <K extends SpacePanelData["key"]>(key: K, name: string, href: string) => ({
  key,
  name,
  href,
});

export const GALLERY: GallerySpace[] = [
  {
    title: "Bienestar",
    panels: [
      {
        note: "Al día: todos los días registrados, sin faltas",
        panel: {
          ...base("bienestar", "Bienestar", `/bienestar/${ID}`),
          state: { kind: "al_dia", label: "Registro al día" },
          sentence: "Asistió diecinueve días de mayo, sin faltas.",
          source: "Registro de asistencia · Mié 26 may",
          figure: { kind: "asistencia", weeks: MAY_FULL },
        },
      },
      {
        note: "Una falta, y un día que el colegio todavía no registra (no lo debe la familia)",
        panel: {
          ...base("bienestar", "Bienestar", `/bienestar/${ID}`),
          state: { kind: "en_curso", label: "Un día sin registro" },
          sentence: "Asistió dieciocho días de mayo y faltó un día.",
          source: "Registro de asistencia · Mar 25 may",
          figure: { kind: "asistencia", weeks: MAY },
        },
      },
      {
        note: "Vacío: el mes empieza",
        panel: {
          ...base("bienestar", "Bienestar", `/bienestar/${ID}`),
          state: { kind: "sin_registros", label: "Todavía sin registros" },
          sentence: "Todavía no hay asistencia registrada en mayo.",
          source: "Registro de asistencia · mayo",
          figure: emptyFigure("bienestar"),
        },
      },
    ],
  },
  {
    title: "Aprendizajes",
    panels: [
      {
        note: "Nuevo desde el lunes",
        panel: {
          ...base("aprendizajes", "Aprendizajes", `/aprendizajes/${ID}`),
          state: { kind: "nuevo", label: "Nuevo desde el lunes" },
          sentence: "Una evidencia nueva en Perspectivas globales.",
          source: "Registrado por Prof. Lucía M. · Lun 24 may",
          figure: {
            kind: "evidencias",
            cap: 6,
            columns: [
              { n: 2, fresh: 0 },
              { n: 1, fresh: 0 },
              { n: 0, fresh: 0 },
              { n: 1, fresh: 0 },
              { n: 1, fresh: 0 },
              { n: 2, fresh: 1 },
              { n: 0, fresh: 0 },
              { n: 1, fresh: 0 },
            ],
          },
        },
      },
      {
        note: "Al día",
        panel: {
          ...base("aprendizajes", "Aprendizajes", `/aprendizajes/${ID}`),
          state: { kind: "al_dia", label: "Al día" },
          sentence: "Seis evidencias en seis cursos en lo que va del II bimestre.",
          source: "Registrado por Prof. Lucía M. · Vie 21 may",
          figure: {
            kind: "evidencias",
            cap: 6,
            columns: [1, 1, 0, 1, 1, 1, 0, 1].map((n) => ({ n, fresh: 0 })),
          },
        },
      },
      {
        note: "Vacío",
        panel: {
          ...base("aprendizajes", "Aprendizajes", `/aprendizajes/${ID}`),
          state: { kind: "sin_registros", label: "Todavía sin registros" },
          sentence: "Todavía no hay evidencias registradas en el II bimestre.",
          source: "Registro de aprendizajes · II bimestre",
          figure: emptyFigure("aprendizajes"),
        },
      },
    ],
  },
  {
    title: "Mapa Personal",
    panels: [
      {
        note: "Comparte dos metas (las privadas no se dibujan ni se cuentan)",
        panel: {
          ...base("mapa", "Mapa Personal", `/mapa/${ID}`),
          state: { kind: "al_dia", label: "Lo decide Valentina" },
          sentence: "Valentina comparte dos metas con ustedes: Ser y Oficio.",
          source: "Metas que Valentina comparte · al Jue 27 may",
          figure: LANES(["ser", "oficio"]),
        },
      },
      {
        note: "Early Years: «Mi camino»",
        panel: {
          ...base("mapa", "Mi camino", `/mapa/${ID}`),
          state: { kind: "al_dia", label: "Lo decide Thiago" },
          sentence: "Thiago comparte una meta con ustedes: Ser.",
          source: "Metas que Thiago comparte · al Jue 27 may",
          figure: LANES(["ser"]),
        },
      },
      {
        note: "No comparte ninguna",
        panel: {
          ...base("mapa", "Mapa Personal", `/mapa/${ID}`),
          state: { kind: "sin_registros", label: "Lo decide Valentina" },
          sentence: "Valentina todavía no comparte metas con ustedes.",
          source: "Lo que Valentina decide compartir · al Jue 27 may",
          figure: emptyFigure("mapa"),
        },
      },
    ],
  },
  {
    title: "Futuro",
    panels: [
      {
        note: "Global Secondary: Paradise Ascend",
        panel: {
          ...base("futuro", "Futuro", `/ascend/${ID}`),
          state: { kind: "en_curso", label: "Explora · 3.º" },
          sentence:
            "Mateo todavía explora, y es lo normal: la ruta empieza explorando, no eligiendo.",
          source: "Paradise Ascend · último registro: Jue 20 may",
          figure: {
            kind: "ascend",
            active: true,
            steps: [
              { label: "Se conoce", state: "hecho" },
              { label: "Explora", state: "actual" },
              { label: "Compara", state: "pendiente" },
              { label: "Decide y postula", state: "pendiente" },
            ],
          },
        },
      },
      {
        note: "Antes de Global Secondary: por venir, no un error",
        panel: {
          ...base("futuro", "Futuro", `/futuro/${ID}`),
          state: { kind: "por_venir", label: "Llega en Global Secondary" },
          sentence:
            "Paradise Ascend empieza para Valentina en Global Secondary, después de 6.º de Global Primary.",
          source: "Paradise Ascend · incluido en la pensión de Global Secondary",
          figure: {
            kind: "ascend",
            active: false,
            steps: ["Se conoce", "Explora", "Compara", "Decide y postula"].map((label) => ({
              label,
              state: "pendiente" as const,
            })),
          },
        },
      },
    ],
  },
  {
    title: "Comunicación",
    panels: [
      {
        note: "Pendiente de su respuesta",
        panel: {
          ...base("comunicacion", "Comunicación", `/comunicacion?hijo=${ID}`),
          state: { kind: "pendiente", label: "Pendiente de su respuesta" },
          sentence: "El Momento del 21 de mayo espera su respuesta.",
          source: "Momento de la semana · Vie 21 may",
          figure: {
            kind: "conversacion",
            weeks: [6, 7, 8, 9, 10, 11, 12, 13].map((week) => ({
              week,
              momento: week < 13,
              replied: week === 9,
              read: week === 9,
            })),
          },
        },
      },
      {
        note: "Respuesta enviada, sin leer",
        panel: {
          ...base("comunicacion", "Comunicación", `/comunicacion?hijo=${ID}`),
          state: { kind: "en_curso", label: "Respuesta enviada" },
          sentence: "Usted respondió el Momento del 21 de mayo; su tutora aún no lee su respuesta.",
          source: "Su respuesta · Vie 21 may",
          figure: {
            kind: "conversacion",
            weeks: [6, 7, 8, 9, 10, 11, 12, 13].map((week) => ({
              week,
              momento: week < 13,
              replied: week === 9 || week === 12,
              read: week === 9,
            })),
          },
        },
      },
      {
        note: "Al día: la tutora leyó",
        panel: {
          ...base("comunicacion", "Comunicación", `/comunicacion?hijo=${ID}`),
          state: { kind: "al_dia", label: "Al día" },
          sentence: "Su tutora leyó su respuesta el 22 de mayo.",
          source: "Su respuesta · Vie 21 may",
          figure: {
            kind: "conversacion",
            weeks: [6, 7, 8, 9, 10, 11, 12, 13].map((week) => ({
              week,
              momento: week < 13,
              replied: week === 12,
              read: week === 12,
            })),
          },
        },
      },
    ],
  },
  {
    title: "Resumen del bimestre",
    panels: [
      {
        note: "En curso",
        panel: {
          ...base("resumen", "Resumen del bimestre", `/resumen/${ID}`),
          state: { kind: "en_curso", label: "Semana 3 de 10" },
          sentence: "Dos Momentos y seis evidencias en lo que va del II bimestre.",
          source: "Registros del colegio · Bimestres de ejemplo",
          figure: {
            kind: "bimestres",
            bimesters: [
              { roman: "I", state: "hecho", fill: 1 },
              { roman: "II", state: "en_curso", fill: 0.3 },
              { roman: "III", state: "por_venir", fill: 0 },
              { roman: "IV", state: "por_venir", fill: 0 },
            ],
          },
        },
      },
      {
        note: "Vacío: el bimestre empieza",
        panel: {
          ...base("resumen", "Resumen del bimestre", `/resumen/${ID}`),
          state: { kind: "en_curso", label: "Semana 1 de 10" },
          sentence: "El II bimestre todavía no tiene registros de Valentina.",
          source: "Registros del colegio · Bimestres de ejemplo",
          figure: {
            kind: "bimestres",
            bimesters: [
              { roman: "I", state: "hecho", fill: 1 },
              { roman: "II", state: "en_curso", fill: 0.1 },
              { roman: "III", state: "por_venir", fill: 0 },
              { roman: "IV", state: "por_venir", fill: 0 },
            ],
          },
        },
      },
    ],
  },
  {
    title: "Ruta de familias",
    panels: [
      {
        note: "La práctica que trae el último Momento",
        panel: {
          ...base("ruta", "Ruta de familias", `/ruta?hijo=${ID}`),
          state: { kind: "en_curso", label: "Práctica de mayo" },
          sentence:
            "El último Momento de Valentina trae la práctica de mayo: «Preguntar y esperar».",
          source: "Práctica de ejemplo · Momento del Vie 21 may",
          figure: {
            kind: "meses",
            months: MONTHS.map((label, i) => ({
              label,
              state: i < 2 ? "hecho" : i === 2 ? "ahora" : "por_venir",
            })),
          },
        },
      },
      {
        note: "Sin práctica registrada",
        panel: {
          ...base("ruta", "Ruta de familias", `/ruta?hijo=${ID}`),
          state: { kind: "sin_registros", label: "Todavía sin práctica" },
          sentence: "Todavía no hay una práctica de mayo para la familia de Valentina.",
          source: "Ruta de familias",
          figure: emptyFigure("ruta"),
        },
      },
    ],
  },
  {
    title: "Comunidad",
    panels: [
      {
        note: "Por venir en junio",
        panel: {
          ...base("comunidad", "Comunidad", `/comunidad?hijo=${ID}`),
          state: { kind: "por_venir", label: "Por venir en junio" },
          sentence: "Reunión de aula con las familias, jueves 3 de junio.",
          source: "Registrado por Prof. Lucía M. · Fecha de ejemplo",
          figure: { kind: "fecha", date: "2027-06-03", activities: GP_COUNT },
        },
      },
      {
        note: "Sin fechas: las actividades del año, todavía sin fecha",
        panel: {
          ...base("comunidad", "Comunidad", `/comunidad?hijo=${ID}`),
          state: { kind: "sin_registros", label: "Sin fechas todavía" },
          sentence: `${GP_ACTIVITIES} actividades del colegio en Global Primary este año, todavía sin fecha.`,
          source: activitySourceLine("familia"),
          figure: { kind: "fecha", date: null, activities: GP_COUNT },
        },
      },
    ],
  },
];

/** A panel whose loader failed. */
export const UNAVAILABLE = unavailablePanel("aprendizajes", { id: ID, stage: "global_primary" });

/**
 * One full set of eight for one child, Valentina (Global Primary), in Inicio's order: the
 * first panel of each space, except Futuro, where hers is the one before Global Secondary.
 */
export const INICIO_SET: SpacePanelData[] = SPACE_KEYS.map((key) => {
  const panels = GALLERY.find((g) => g.panels[0]!.panel.key === key)!.panels;
  return key === "futuro"
    ? panels.find((p) => p.panel.state.kind === "por_venir")!.panel
    : panels[0]!.panel;
});

export const CHILDREN = [
  { id: "a", firstName: "Valentina", stage: "global_primary" as const },
  { id: "b", firstName: "Mateo", stage: "global_secondary" as const },
  { id: "c", firstName: "Thiago", stage: "early_years" as const },
];
