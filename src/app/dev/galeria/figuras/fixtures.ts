/**
 * Fictional data for the figure gallery: the seed's calendar (40 weeks from Monday 1 March
 * 2027, a long holiday in week 4, today in week 13) and invented records in the shapes the
 * screens will pass. Nothing here is real; names come from the fictional seed.
 */
import type { PdpQuestion } from "@/lib/domain/enums";
import { PDP_QUESTIONS } from "@/lib/domain/enums";
import { addDays, studentShortName } from "@/lib/format";
import type { LoomRow, Series, StateMarkKind, Step, TallyItem } from "@/components/viz";
import { weekAxis, type ThreadKnot, type WeekRowLike } from "@/lib/viz";
import { CURRENT_WEEK, HOLIDAY_WEEK, SECTIONS, WEEK_COUNT, YEAR_STARTS_ON } from "@/seed/data";

export const TODAY = CURRENT_WEEK;

export function weekRows(): WeekRowLike[] {
  return Array.from({ length: WEEK_COUNT }, (_, i) => {
    const starts_on = addDays(YEAR_STARTS_ON, i * 7);
    const holiday = i + 1 === HOLIDAY_WEEK.number;
    return {
      number: i + 1,
      starts_on,
      ends_on: addDays(starts_on, 4),
      is_holiday: holiday,
      holiday_label: holiday ? HOLIDAY_WEEK.label : null,
    };
  });
}

export const WEEKS = weekAxis(weekRows(), TODAY);
/** The first week of the year: nothing delivered yet. */
export const WEEKS_AT_START = weekAxis(weekRows(), 1);

/** A small deterministic generator, so the gallery looks the same on every load. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const href = (who: string, week: number) => `#${who}-${week}`;

/** Valentina, 4.º B: eleven windows, every school week so far, five replies. */
export const VALENTINA: ThreadKnot[] = [
  [1, "ser", "Se presentó a la clase con tres cosas que le gusta hacer."],
  [2, "contribucion", "Ordenó con su grupo los libros de la biblioteca del aula."],
  [3, "oficio", "Midió el largo de cada pluma con regla y anotó las medidas."],
  [5, "caracter", "Esperó su turno en la asamblea y resumió lo que se dijo."],
  [6, null, "Dibujó el ciclo del agua y se lo explicó a su grupo."],
  [7, "caracter", "Devolvió un lápiz ajeno cuando nadie la miraba."],
  [8, "contribucion", "Propuso medir cuánta agua ahorra el riego por goteo."],
  [9, "ser", "Se frustró con las fracciones, pidió ayuda y terminó."],
  [10, "caracter", "Asumió el cargo de registrar el riego del huerto."],
  [11, "oficio", "Leyó en voz alta su texto y defendió su idea."],
  [12, "oficio", "Explicó el gráfico de las plumas a toda la clase."],
].map(([week, lane, label]) => ({
  week: week as number,
  lane: lane as PdpQuestion | null,
  label: label as string,
  href: href("valentina", week as number),
  reply: [2, 5, 8, 11, 12].includes(week as number),
}));

/** Mateo, 3.º A: weeks without a window, a hard week (open knot), two replies. */
export const MATEO: ThreadKnot[] = (
  [
    { week: 1, lane: "ser", label: "Escribió lo que espera aprender este año." },
    { week: 2, lane: "oficio", label: "Armó solo el circuito de la práctica de física." },
    {
      week: 5,
      lane: "contribucion",
      label: "Organizó la mesa de reciclaje del recreo.",
      reply: true,
    },
    { week: 7, lane: "oficio", label: "Presentó su análisis del poema ante el grupo." },
    { week: 8, lane: "caracter", label: "Reconoció un error en su informe y lo corrigió." },
    {
      week: 10,
      lane: null,
      variant: "dificil" as const,
      label: "Le costó entregar a tiempo; su tutor propuso un plan.",
      reply: true,
    },
    { week: 12, lane: "ser", label: "Eligió el tema de su proyecto: la energía solar." },
  ] satisfies ThreadKnot[]
).map((k) => ({ ...k, href: href("mateo", k.week) }));

/** Thiago, Sala de 4 años: a mini thread only. */
export const THIAGO: ThreadKnot[] = [1, 2, 3, 5, 6, 7, 9, 10, 11, 12].map((week, i) => ({
  week,
  lane: PDP_QUESTIONS[(i * 3 + 1) % 4]!,
  label: "Momento de la Sala de 4 años",
  reply: week % 3 === 0,
}));

/** «Lo que hay detrás» of Valentina's eleven windows, by kind and by learning area. */
export const BEHIND_KINDS: TallyItem[] = [
  { key: "aprendizaje", label: "Lo que aprendió", n: 9 },
  { key: "mapa", label: "Su Mapa Personal", n: 6 },
  { key: "valor", label: "El valor que se vio", n: 5 },
  { key: "aula", label: "En el aula", n: 2 },
];
export const BEHIND_AREAS: TallyItem[] = [
  { key: "cyt", label: "Ciencia y Tecnología", n: 4 },
  { key: "mat", label: "Matemática", n: 3 },
  { key: "com", label: "Comunicación", n: 2 },
  { key: "ing", label: "Inglés", n: 1 },
  { key: "glo", label: "Perspectivas globales", n: 1 },
];

/** The week's path in 4.º B (18 students). */
export const PIPELINE: Step[] = [
  { key: "capturados", label: "Momentos capturados", n: 17 },
  { key: "borradores", label: "Borradores", n: 17 },
  { key: "aprobadas", label: "Aprobados", n: 16, note: "antes de las 4:00 p. m." },
  { key: "entregadas", label: "Entregados", n: 16 },
  { key: "abiertas", label: "Abiertos", n: 13, note: "antes del lunes" },
  { key: "respondidas", label: "Respondidos", n: 7 },
];

/** Paradise Ascend for a Global Secondary 3.º student. */
export const ASCEND: Step[] = [
  { key: "explora", label: "Explora", state: "hecho", note: "1.er bimestre" },
  { key: "compara", label: "Compara", state: "actual" },
  { key: "decide", label: "Decide y postula", state: "pendiente", note: "5.º año" },
];

const STATE_MIX: StateMarkKind[] = [
  "aprobado",
  "aprobado",
  "aprobado",
  "borrador",
  "por_revisar",
  "capturado",
  "aprobado",
  "borrador",
  "sin_momento",
];

/** The telar of 4.º B: the seed's eighteen students, eleven school weeks, this week's state. */
export function telar(): LoomRow[] {
  const section = SECTIONS.find((s) => s.key === "4b")!;
  const rnd = random(4);
  return section.students.map((st, si) => {
    const knots =
      st.key === "valentina"
        ? VALENTINA
        : WEEKS.filter((w) => w.state === "lectiva" && w.number < TODAY)
            .filter(() => rnd() > 0.16)
            .map((w) => ({
              week: w.number,
              lane: PDP_QUESTIONS[Math.floor(rnd() * 4)]! as PdpQuestion | null,
              variant: (rnd() > 0.985 ? "dificil" : "ventana") as ThreadKnot["variant"],
              label: "Momento entregado",
              reply: rnd() > 0.62,
            }));
    const touched = new Set(knots.map((k) => k.lane));
    const name = studentShortName(st.first, st.last);
    return {
      id: st.key,
      label: name,
      href: `#telar-${st.key}`,
      cells: [
        ...knots.map((k) => ({
          week: k.week,
          kind: "knot" as const,
          variant: k.variant,
          label: k.label,
          reply: k.reply,
          href: `#telar-${st.key}-${k.week}`,
        })),
        {
          week: TODAY,
          kind: "state" as const,
          state: STATE_MIX[si % STATE_MIX.length]!,
          href: "#revision",
        },
      ],
      aside: Object.fromEntries(
        PDP_QUESTIONS.map((q) => [q, { kind: "presence" as const, present: touched.has(q) }]),
      ),
    };
  });
}

/** The tela: twelve fictional sections, the share of each that received a window. */
export function tela(): LoomRow[] {
  const sections: [string, "early-years" | "global-primary" | "global-secondary", string][] = [
    ["Sala de 3 años", "early-years", "Early Years"],
    ["Sala de 4 años", "early-years", "Early Years"],
    ["Sala de 5 años", "early-years", "Early Years"],
    ["1.º A", "global-primary", "Global Primary"],
    ["2.º A", "global-primary", "Global Primary"],
    ["3.º A", "global-primary", "Global Primary"],
    ["4.º B", "global-primary", "Global Primary"],
    ["5.º A", "global-primary", "Global Primary"],
    ["6.º A", "global-primary", "Global Primary"],
    ["1.º A", "global-secondary", "Global Secondary"],
    ["2.º A", "global-secondary", "Global Secondary"],
    ["3.º A", "global-secondary", "Global Secondary"],
  ];
  const rnd = random(12);
  return sections.map(([name, stage, stageLabel], i) => {
    const of = 15 + Math.floor(rnd() * 6);
    const start = i === 10 ? 3 : 1; // one section began its windows in week 3
    return {
      id: `${stage}-${name}`,
      label: name.replace(/(\.º) /, "$1 "),
      note: stageLabel,
      stage,
      href: `#tela-${i}`,
      cells: WEEKS.filter((w) => w.state === "lectiva" && w.number < TODAY).map((w) => {
        const n =
          w.number < start
            ? 0
            : Math.max(
                0,
                of -
                  Math.floor(rnd() * (w.number < 4 ? 8 : 4)) -
                  (i === 7 && w.number === 9 ? 9 : 0),
              );
        return { week: w.number, kind: "share" as const, n, of, href: `#tela-${i}-${w.number}` };
      }),
    };
  });
}

/** 4.º B, week by week: delivered, opened before Monday, replied (18 enrolled). */
export function section4bTrend(): Series[] {
  const rnd = random(7);
  const weeks = WEEKS.filter((w) => w.state === "lectiva" && w.number < TODAY).map((w) => w.number);
  const delivered = weeks.map((week) => ({ week, n: 15 + Math.floor(rnd() * 4) }));
  const opened = delivered.map(({ week, n }) => ({
    week,
    n: Math.max(0, n - 1 - Math.floor(rnd() * 5)),
  }));
  const replied = opened.map(({ week, n }) => ({
    week,
    n: Math.max(0, Math.floor(n / 2) - 1 + Math.floor(rnd() * 3)),
  }));
  const of = weeks.map((week) => ({ week, n: 18 }));
  return [
    { key: "entregadas", label: "Momentos entregados", values: delivered, of },
    { key: "abiertas", label: "Abiertos antes del lunes", values: opened, of },
    { key: "respondidas", label: "Con respuesta de la familia", values: replied, of },
  ];
}
