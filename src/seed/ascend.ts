/**
 * Paradise Ascend in the fictional seed (revision 3, migration 0010): what each Global
 * Secondary student has done on the path, and three hand-written scenarios for the demo.
 *
 * The path and its words come from the school's website (steps in the migration). Where the
 * website is silent the records stay generic: a conversation, an exploration, a piece of
 * evidence recorded by the tutor; a decision or an open question noted by the student. No
 * real university is named; cities abroad are those of the website's city guides. Every
 * person here is invented.
 *
 * The scenarios show that Ascend does not rank one route above another: one student decides
 * towards abroad, one towards Peru, one has not decided yet, and each reads as a normal state.
 */
import type { AscendKind, AscendRoute, AscendStepKey } from "@/lib/ascend/model";

import { SCHOOL_YEAR, type SectionSeed } from "./data";
import { rng, type Rng } from "./random";
import { SECTION_UNITS } from "./school";

/** One record as the seed writes it. `by`: the section tutor's staff key, or "student". */
export interface AscendSeed {
  student: string;
  step: AscendStepKey;
  kind: AscendKind;
  route?: AscendRoute;
  note: string;
  on: string;
}

/** The three scenarios, for /dev («Tres recorridos de Ascend») and the e2e script. */
export const ASCEND_SCENARIOS = [
  {
    key: "fuera",
    student: "5b_naomi",
    title: "Naomi · 5.º B",
    line: "Decide estudiar fuera del Perú: su camino va avanzado, con evidencia en casi cada paso.",
  },
  {
    key: "peru",
    student: "4a_noelia",
    title: "Noelia · 4.º A",
    line: "Decide estudiar en el Perú: otra ruta por el mismo camino, ni mejor ni peor.",
  },
  {
    key: "abierto",
    student: "mateo",
    title: "Mateo · 3.º A",
    line: "Todavía no decide: explora, tiene preguntas abiertas, y eso es lo normal en 3.º.",
  },
] as const;

/** The scenarios' records, hand-written so the demo tells each story with care. */
export const ASCEND_STORIES: Record<string, Omit<AscendSeed, "student">[]> = {
  // 5.º B · towards university abroad, with a plan in Peru as the alternative.
  "5b_naomi": [
    {
      step: "organiza",
      kind: "conversacion",
      note: "Armó con su tutor su primer horario de estudio.",
      on: "2023-04-19",
    },
    {
      step: "se_conoce",
      kind: "conversacion",
      note: "Habló con su tutora de lo que la distrae y de lo que la ayuda a concentrarse.",
      on: "2024-06-12",
    },
    {
      step: "intereses",
      kind: "conversacion",
      note: "Primera conversación de Ascend: le gustan la biología, los idiomas y explicar a otros.",
      on: "2025-04-09",
    },
    {
      step: "intereses",
      kind: "exploracion",
      note: "Hizo su lista de intereses y eligió dos para conocer de cerca.",
      on: "2025-05-14",
    },
    {
      step: "profesion",
      kind: "evidencia",
      note: "Reportaje sobre la ingeniería biomédica y su campo laboral en el Perú, en Comunicación.",
      on: "2025-08-20",
    },
    {
      step: "cv",
      kind: "evidencia",
      note: "Su primer CV y una entrevista de práctica en Business.",
      on: "2025-10-15",
    },
    {
      step: "perfil",
      kind: "evidencia",
      note: "Perfil vocacional: Ingeniería Biomédica, Biología y Nutrición, por investigar.",
      on: "2026-04-22",
    },
    {
      step: "compara",
      kind: "exploracion",
      route: "tacna",
      note: "Revisó qué carreras afines a su perfil se ofrecen en Tacna.",
      on: "2026-06-03",
    },
    {
      step: "compara",
      kind: "exploracion",
      route: "peru",
      note: "Comparó Ingeniería Biomédica en Lima y en Arequipa: costo total y requisitos de ingreso.",
      on: "2026-06-24",
    },
    {
      step: "compara",
      kind: "exploracion",
      route: "extranjero",
      note: "Comparó con el Global Calculator el costo de vivir un mes en Madrid y en Barcelona.",
      on: "2026-07-08",
    },
    {
      step: "familia",
      kind: "conversacion",
      route: "extranjero",
      note: "Reunión con su familia y su tutor: revisaron opciones y presupuesto para estudiar fuera.",
      on: "2026-09-16",
    },
    {
      step: "familia",
      kind: "pregunta",
      route: "extranjero",
      note: "¿Podemos sostener la matrícula y la vida en euros sin depender de una beca?",
      on: "2026-09-16",
    },
    {
      step: "ensayo",
      kind: "evidencia",
      note: "Primer borrador del ensayo de su proyecto de vida, en Comunicación.",
      on: "2027-04-28",
    },
    {
      step: "plan",
      kind: "decision",
      route: "extranjero",
      note: "Mi plan principal: Ingeniería Biomédica en Madrid.",
      on: "2027-05-12",
    },
    {
      step: "plan",
      kind: "decision",
      route: "peru",
      note: "Mi alternativa: la misma carrera en Lima.",
      on: "2027-05-12",
    },
    {
      step: "plan",
      kind: "conversacion",
      note: "Revisó con su tutor su plan principal y su alternativa, con fechas para cada una.",
      on: "2027-05-19",
    },
  ],
  // 4.º A · towards a university in Peru, after looking at all three routes.
  "4a_noelia": [
    {
      step: "se_conoce",
      kind: "conversacion",
      note: "Habló con su tutor de cómo se organiza cuando tiene varias entregas.",
      on: "2025-06-11",
    },
    {
      step: "intereses",
      kind: "conversacion",
      note: "Primera conversación de Ascend: le interesan el agua, las plantas y el trabajo de campo.",
      on: "2026-04-15",
    },
    {
      step: "profesion",
      kind: "exploracion",
      note: "Entrevistó a una ingeniera ambiental que trabaja en Tacna.",
      on: "2026-07-01",
    },
    {
      step: "profesion",
      kind: "evidencia",
      note: "Reportaje sobre la ingeniería ambiental y su campo laboral en el Perú, en Comunicación.",
      on: "2026-08-19",
    },
    {
      step: "cv",
      kind: "evidencia",
      note: "Su primer CV, revisado en Business.",
      on: "2026-10-21",
    },
    {
      step: "perfil",
      kind: "evidencia",
      note: "Perfil vocacional: Ingeniería Ambiental, Agronomía y Biología, por investigar.",
      on: "2027-04-07",
    },
    {
      step: "compara",
      kind: "exploracion",
      route: "tacna",
      note: "Revisó qué ofrecen las universidades de Tacna en Ingeniería Ambiental.",
      on: "2027-04-28",
    },
    {
      step: "compara",
      kind: "exploracion",
      route: "peru",
      note: "Comparó la carrera en Arequipa y en Lima: costo total y requisitos de ingreso.",
      on: "2027-05-05",
    },
    {
      step: "compara",
      kind: "exploracion",
      route: "extranjero",
      note: "Leyó la guía de Ámsterdam y la comparó con los mismos criterios.",
      on: "2027-05-12",
    },
    {
      step: "compara",
      kind: "decision",
      route: "peru",
      note: "Quiero estudiar Ingeniería Ambiental en Arequipa, cerca de casa.",
      on: "2027-05-19",
    },
    {
      step: "compara",
      kind: "decision",
      route: "tacna",
      note: "Mi alternativa: la misma carrera en Tacna.",
      on: "2027-05-19",
    },
    {
      step: "compara",
      kind: "pregunta",
      route: "peru",
      note: "¿Qué pide el colegio profesional para ejercer como ingeniera ambiental?",
      on: "2027-05-19",
    },
  ],
  // 3.º A · has not decided, and is right where 3.º starts: exploring. His windows tell the
  // same weeks (the list of professions, the call, the interview with a civil engineer).
  mateo: [
    {
      step: "organiza",
      kind: "conversacion",
      note: "Armó con su tutor su primer horario de estudio.",
      on: "2025-04-16",
    },
    {
      step: "se_conoce",
      kind: "conversacion",
      note: "Habló con su tutor de lo que le cuesta y de lo que le sale fácil.",
      on: "2026-06-10",
    },
    {
      step: "intereses",
      kind: "exploracion",
      note: "Hizo su primera lista de profesiones: puso cinco y tachó dos el mismo día.",
      on: "2027-03-09",
    },
    {
      step: "intereses",
      kind: "conversacion",
      note: "Primera conversación de Ascend: qué le gusta hacer y qué no tanto.",
      on: "2027-03-24",
    },
    {
      step: "intereses",
      kind: "pregunta",
      note: "¿Me gusta más construir cosas o trabajar con personas?",
      on: "2027-03-24",
    },
    {
      step: "profesion",
      kind: "exploracion",
      note: "Llamó él mismo a un ingeniero civil para pedirle una entrevista.",
      on: "2027-05-06",
    },
    {
      step: "profesion",
      kind: "evidencia",
      note: "Entrevistó a un ingeniero civil para su reportaje de Comunicación.",
      on: "2027-05-19",
    },
    {
      step: "profesion",
      kind: "pregunta",
      note: "Todavía no sé si quiero ser ingeniero. Quiero conocer otra profesión antes de decidir.",
      on: "2027-05-20",
    },
  ],
};

// ── The generated part: every other Global Secondary student ───────────────────────────

const CAREERS = [
  "Ingeniería Civil",
  "Enfermería",
  "Arquitectura",
  "Administración",
  "Medicina",
  "Derecho",
  "Psicología",
  "Ingeniería Ambiental",
  "Diseño Gráfico",
  "Educación",
  "Contabilidad",
  "Ingeniería de Sistemas",
  "Biología",
  "Turismo",
  "Ingeniería Industrial",
  "Nutrición",
] as const;
const PERU_CITIES = ["Arequipa", "Lima", "Cusco", "Trujillo"] as const;
/** Cities of the website's city guides. */
const ABROAD_CITIES = [
  "Madrid",
  "Barcelona",
  "Londres",
  "Edimburgo",
  "París",
  "Ámsterdam",
] as const;

const NOTES = {
  organiza: [
    "Armó con su tutor un horario de estudio para la semana.",
    "Conversó con su tutor sobre cómo organiza sus entregas.",
    "Revisó con su tutor su agenda del bimestre.",
  ],
  se_conoce: [
    "Habló con su tutor de lo que le cuesta y de lo que le sale fácil.",
    "Conversó con su tutor sobre cómo se siente en su grupo.",
    "Habló con su tutor de cómo se organiza cuando tiene varias entregas.",
  ],
  interesesConv: [
    "Primera conversación de Ascend: qué le gusta hacer y qué no.",
    "Conversó con su tutor sobre los cursos que más disfruta.",
    "Primera conversación de Ascend: sus intereses dentro y fuera del colegio.",
  ],
  interesesExpl: [
    "Hizo su primera lista de profesiones que le llaman la atención.",
    "Anotó tres intereses y una actividad para conocer cada uno.",
  ],
  profesionExpl: [
    "Entrevistó a una persona que ejerce una profesión que le interesa.",
    "Acompañó a un familiar en su trabajo y anotó lo que hace en una mañana.",
  ],
  cv: [
    "Su primer CV, revisado en Business.",
    "Su primer CV y una entrevista de práctica en Business.",
  ],
  familia: [
    "Reunión con su familia y su tutor para revisar opciones y presupuesto.",
    "Revisó en familia las opciones de su comparativo y el presupuesto.",
  ],
  ensayo: [
    "Primer borrador del ensayo de su proyecto de vida, en Comunicación.",
    "Presentó en Inglés su proyecto de vida.",
  ],
  postula: [
    "Armó con su tutor el calendario de sus postulaciones.",
    "Revisó con su tutor los documentos que pide cada postulación.",
  ],
  preguntas: {
    intereses: [
      "¿Qué me gusta tanto como para estudiarlo varios años?",
      "¿Me gusta más trabajar con personas o con cosas?",
    ],
    profesion: ["¿Cómo es un día de trabajo de verdad en esa profesión?"],
    perfil: ["¿Y si ninguna de las tres carreras es la mía?"],
    compara: [
      "¿Qué pide el colegio profesional para ejercer en el Perú?",
      "¿Podemos sostener toda la carrera sin depender de una beca?",
    ],
    plan: ["¿Qué hago si no alcanzo la nota de corte?"],
  },
} as const;

/** A date in the given year and month, on a weekday-ish day (the 3rd to the 26th). */
function day(r: Rng, year: number, month: number, maxDay = 26): string {
  const d = r.int(3, maxDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function placeFor(r: Rng, route: AscendRoute): string {
  if (route === "tacna") return "Tacna";
  return route === "peru" ? r.pick(PERU_CITIES) : r.pick(ABROAD_CITIES);
}

function compareNote(r: Rng, route: AscendRoute, career: string): string {
  if (route === "tacna")
    return r.pick([
      `Revisó qué universidades de Tacna ofrecen ${career}.`,
      "Fue a la charla de orientación de una universidad de Tacna.",
    ]);
  if (route === "peru") {
    const city = r.pick(PERU_CITIES);
    return r.pick([
      `Comparó ${career} en ${city}: costo total y requisitos de ingreso.`,
      `Revisó cuánto dura ${career} en ${city} y qué pide para entrar.`,
    ]);
  }
  const city = r.pick(ABROAD_CITIES);
  return r.pick([
    `Comparó con el Global Calculator el costo de vivir un mes en ${city}.`,
    `Leyó la guía de ${city} y anotó sus tres preguntas para la familia.`,
  ]);
}

/** Generated records for one student of grade `grade` (1–5) in SCHOOL_YEAR, before today. */
function generate(key: string, grade: number): Omit<AscendSeed, "student">[] {
  const r = rng(`ascend:${key}`);
  const out: Omit<AscendSeed, "student">[] = [];
  const yearOf = (g: number) => SCHOOL_YEAR - (grade - g);
  const now = SCHOOL_YEAR;
  const careers = r.shuffle(CAREERS).slice(0, 3);
  const routes = r.shuffle(["tacna", "peru", "extranjero"] as const);

  // 1.º and 2.º: Se conoce, in Tutoría.
  if (grade === 1)
    out.push({
      step: "organiza",
      kind: "conversacion",
      note: r.pick(NOTES.organiza),
      on: day(r, now, r.int(4, 5), 21),
    });
  if (grade >= 2 && r.chance(grade === 2 ? 0.9 : 0.35))
    out.push({
      step: "organiza",
      kind: "conversacion",
      note: r.pick(NOTES.organiza),
      on: day(r, yearOf(1), 4),
    });
  if (grade >= 3 && r.chance(0.55))
    out.push({
      step: "se_conoce",
      kind: "conversacion",
      note: r.pick(NOTES.se_conoce),
      on: day(r, yearOf(2), 6),
    });
  if (grade < 3) return out;

  // 3.º: Explora.
  const explora = yearOf(3);
  const current3 = grade === 3;
  if (r.chance(0.92))
    out.push({
      step: "intereses",
      kind: "conversacion",
      note: r.pick(NOTES.interesesConv),
      on: day(r, explora, current3 ? 4 : 4),
    });
  if (r.chance(0.6))
    out.push({
      step: "intereses",
      kind: "exploracion",
      note: r.pick(NOTES.interesesExpl),
      on: day(r, explora, current3 ? 3 : 5),
    });
  if (current3) {
    if (r.chance(0.45))
      out.push({
        step: "profesion",
        kind: "exploracion",
        note: r.pick(NOTES.profesionExpl),
        on: day(r, explora, 5, 21),
      });
    if (r.chance(0.3))
      out.push({
        step: "intereses",
        kind: "pregunta",
        note: r.pick(NOTES.preguntas.intereses),
        on: day(r, explora, 5, 21),
      });
    return out;
  }
  if (r.chance(0.5))
    out.push({
      step: "profesion",
      kind: "exploracion",
      note: r.pick(NOTES.profesionExpl),
      on: day(r, explora, 7),
    });
  if (r.chance(0.88))
    out.push({
      step: "profesion",
      kind: "evidencia",
      note: `Reportaje sobre ${careers[0]!.toLowerCase()} y su campo laboral en el Perú, en Comunicación.`,
      on: day(r, explora, 8),
    });
  if (r.chance(0.82))
    out.push({ step: "cv", kind: "evidencia", note: r.pick(NOTES.cv), on: day(r, explora, 10) });

  // 4.º: Compara.
  const compara = yearOf(4);
  const current4 = grade === 4;
  if (r.chance(current4 ? 0.8 : 0.88))
    out.push({
      step: "perfil",
      kind: "evidencia",
      note: `Perfil vocacional: ${careers[0]}, ${careers[1]} y ${careers[2]}, por investigar.`,
      on: day(r, compara, 4),
    });
  const explored = current4
    ? r.weighted({ "0": 30, "1": 45, "2": 25 })
    : r.weighted({ "1": 30, "2": 40, "3": 30 });
  for (const route of routes.slice(0, Number(explored)))
    out.push({
      step: "compara",
      kind: "exploracion",
      route,
      note: compareNote(r, route, r.pick(careers)),
      on: day(r, compara, current4 ? 5 : r.int(6, 8), current4 ? 21 : 26),
    });
  if (current4) {
    if (Number(explored) > 0 && r.chance(0.25)) {
      const route = routes[0]!;
      out.push({
        step: "compara",
        kind: "decision",
        route,
        note: `Quiero estudiar ${careers[0]} ${route === "tacna" ? "en Tacna" : `en ${placeFor(r, route)}`}.`,
        on: day(r, compara, 5, 21),
      });
    }
    if (r.chance(0.35))
      out.push({
        step: r.chance(0.5) ? "perfil" : "compara",
        kind: "pregunta",
        note: r.pick([...NOTES.preguntas.perfil, ...NOTES.preguntas.compara]),
        on: day(r, compara, 5, 21),
      });
    return out;
  }
  if (r.chance(0.6))
    out.push({
      step: "familia",
      kind: "conversacion",
      route: r.chance(0.5) ? routes[0] : undefined,
      note: r.pick(NOTES.familia),
      on: day(r, compara, 9),
    });

  // 5.º: Decide y postula (this year, before today).
  const decide = yearOf(5);
  if (r.chance(0.5))
    out.push({
      step: "ensayo",
      kind: "evidencia",
      note: r.pick(NOTES.ensayo),
      on: day(r, decide, r.int(4, 5), 21),
    });
  if (r.chance(0.58)) {
    const main = routes[0]!;
    out.push({
      step: "plan",
      kind: "decision",
      route: main,
      note: `Mi plan principal: ${careers[0]} ${main === "tacna" ? "en Tacna" : `en ${placeFor(r, main)}`}.`,
      on: day(r, decide, 5, 21),
    });
    if (r.chance(0.5)) {
      const alt = routes[1]!;
      out.push({
        step: "plan",
        kind: "decision",
        route: alt,
        note: `Mi alternativa: ${r.pick(careers)} ${alt === "tacna" ? "en Tacna" : `en ${placeFor(r, alt)}`}.`,
        on: day(r, decide, 5, 21),
      });
    }
  }
  if (r.chance(0.14))
    out.push({
      step: "postula",
      kind: "conversacion",
      note: r.pick(NOTES.postula),
      on: day(r, decide, 5, 21),
    });
  if (r.chance(0.3))
    out.push({
      step: "plan",
      kind: "pregunta",
      note: r.pick([...NOTES.preguntas.plan, ...NOTES.preguntas.compara]),
      on: day(r, decide, 5, 21),
    });
  return out;
}

/** Every Global Secondary student's records: the scenarios as written, the rest generated. */
export function planAscend(sections: readonly SectionSeed[]): AscendSeed[] {
  const out: AscendSeed[] = [];
  for (const section of sections) {
    if (section.stage !== "global_secondary") continue;
    const grade = SECTION_UNITS[section.key]?.grade;
    if (!grade) throw new Error(`seed: no grade for section ${section.key}`);
    for (const st of section.students) {
      const rows = ASCEND_STORIES[st.key] ?? generate(st.key, grade);
      for (const row of rows) out.push({ student: st.key, ...row });
    }
  }
  return out;
}
