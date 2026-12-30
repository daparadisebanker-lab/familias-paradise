/**
 * Fictional seed data (E0-08). Every person, name, phone number and address here is
 * invented. Copy follows docs/DESIGN_GUIDE.md §6 and is consistent with the reference
 * screens V01–V08. Never add real people, the school director's name, real teacher names,
 * religion, Cambridge/IB claims or statistics.
 */
import type { BehindKind, PdpQuestion, Stage } from "@/lib/domain/enums";
import type { StaffRole } from "@/lib/db";

import { MORE_SECTIONS, MORE_STAFF, MORE_SYLLABUS } from "./school";

export const SCHOOL_YEAR = 2027;
/** Monday of week 1. Week 12 ends Friday 21 May 2027 (V01). */
export const YEAR_STARTS_ON = "2027-03-01";
export const WEEK_COUNT = 40;
/** Week 4 (22–26 mar) has a long holiday: no cycle that week. */
export const HOLIDAY_WEEK = { number: 4, label: "Feriado largo" } as const;
/** The demo's "this week" (24–28 may). Weeks before it are history. */
export const CURRENT_WEEK = 13;
/** Default demo clock: Thursday of the current week, mid-morning in Lima. */
export const DEMO_NOW = "2027-05-27T10:00:00-05:00";

// ── Staff ────────────────────────────────────────────────────────────────────────────
export interface StaffSeed {
  key: string;
  displayName: string;
  fullName: string;
  role: StaffRole;
  email: string;
}

export const STAFF: StaffSeed[] = [
  {
    key: "lucia",
    displayName: "Prof. Lucía M.",
    fullName: "Lucía Medina Arce",
    role: "tutor",
    email: "lucia.medina@docentes.example.com",
  },
  {
    key: "diego",
    displayName: "Prof. Diego R.",
    fullName: "Diego Rivas Coaguila",
    role: "tutor",
    email: "diego.rivas@docentes.example.com",
  },
  {
    key: "carla",
    displayName: "Miss Carla V.",
    fullName: "Carla Valdivia Ponce",
    role: "tutor",
    email: "carla.valdivia@docentes.example.com",
  },
  // Tutors of the other six sections (school.ts).
  ...MORE_STAFF,
  {
    key: "andres",
    displayName: "Prof. Andrés T.",
    fullName: "Andrés Tejada Luque",
    role: "teacher",
    email: "andres.tejada@docentes.example.com",
  },
  {
    key: "rosa",
    displayName: "Prof. Rosa C.",
    fullName: "Rosa Cornejo Flores",
    role: "coordinator",
    email: "rosa.cornejo@docentes.example.com",
  },
  {
    key: "teresa",
    displayName: "Prof. Teresa N.",
    fullName: "Teresa Núñez Alva",
    role: "leadership",
    email: "teresa.nunez@docentes.example.com",
  },
  {
    key: "mariela",
    displayName: "Ps. Mariela G.",
    fullName: "Mariela Gutiérrez Pino",
    role: "psychology",
    email: "mariela.gutierrez@docentes.example.com",
  },
  {
    key: "karen",
    displayName: "Karen L.",
    fullName: "Karen Llanos Ibáñez",
    role: "admin",
    email: "oficina@docentes.example.com",
  },
  // Honest by Paradise (src/seed/honest.ts).
  {
    key: "paola",
    displayName: "Paola P.",
    fullName: "Paola Palza Rejas",
    role: "honest_manager",
    email: "paola.palza@honest.example.com",
  },
  {
    key: "marco",
    displayName: "Marco A.",
    fullName: "Marco Alanoca Vera",
    role: "kitchen",
    email: "marco.alanoca@honest.example.com",
  },
  {
    key: "elena",
    displayName: "Elena S.",
    fullName: "Elena Siles Osco",
    role: "distribution",
    email: "elena.siles@honest.example.com",
  },
];

// ── Sections and students ────────────────────────────────────────────────────────────
export interface SectionSeed {
  key: string;
  name: string;
  gradeLabel: string;
  stage: Stage;
  tutor: string;
  /** Family-facing role line for the signature: "su tutora", "su maestra". */
  tutorRoleLine: string;
  teachers: { staff: string; area: string }[];
  students: { key: string; first: string; last: string; born: string; pronoun?: "el" | "ella" }[];
}

export const SECTIONS: SectionSeed[] = [
  {
    key: "4b",
    name: "4.º B",
    gradeLabel: "4.º de primaria",
    stage: "global_primary",
    tutor: "lucia",
    tutorRoleLine: "su tutora",
    teachers: [{ staff: "andres", area: "Inglés" }],
    students: [
      { key: "valentina", first: "Valentina", last: "Quispe Torres", born: "2017-09-12" },
      { key: "samuel", first: "Samuel", last: "Tapia Gómez", born: "2017-06-03" },
      { key: "camila", first: "Camila", last: "Ramos Huamán", born: "2017-11-21" },
      { key: "joaquin", first: "Joaquín", last: "Pinto Salas", born: "2017-04-15" },
      { key: "ariana", first: "Ariana", last: "López Cutipa", born: "2017-08-30" },
      { key: "bruno", first: "Bruno", last: "Mendoza Paredes", born: "2017-02-11" },
      { key: "emilia", first: "Emilia", last: "Flores Chambi", born: "2017-12-05" },
      { key: "nicolas", first: "Nicolás", last: "Aguilar Ticona", born: "2017-07-19" },
      { key: "sofia", first: "Sofía", last: "Mamani Cruz", born: "2017-05-08" },
      { key: "lucas", first: "Lucas", last: "Condori Rojas", born: "2017-03-27" },
      { key: "isabella", first: "Isabella", last: "Vargas Apaza", born: "2017-10-02" },
      { key: "gael", first: "Gael", last: "Huanca Medina", born: "2017-01-23" },
      { key: "luciana", first: "Luciana", last: "Choque Pari", born: "2017-09-28" },
      { key: "adrian", first: "Adrián", last: "Coaquira Laura", born: "2017-06-14" },
      { key: "renata", first: "Renata", last: "Cáceres Yupanqui", born: "2017-08-09" },
      { key: "fabian", first: "Fabián", last: "Ccama Nina", born: "2017-04-01" },
      { key: "antonella", first: "Antonella", last: "Velásquez Quispe", born: "2017-11-30" },
      { key: "santiago", first: "Santiago", last: "Calizaya Ortiz", born: "2017-02-25" },
    ],
  },
  {
    key: "3a",
    name: "3.º A",
    gradeLabel: "3.º de secundaria",
    stage: "global_secondary",
    tutor: "diego",
    tutorRoleLine: "su tutor",
    teachers: [{ staff: "andres", area: "Inglés" }],
    students: [
      { key: "mateo", first: "Mateo", last: "Quispe Torres", born: "2012-11-03" },
      { key: "daniela", first: "Daniela", last: "Rojas Mamani", born: "2012-05-17" },
      { key: "sebastian", first: "Sebastián", last: "Ticona Flores", born: "2012-08-22" },
      { key: "valeria", first: "Valeria", last: "Cutipa Ramos", born: "2012-03-09" },
      { key: "rodrigo", first: "Rodrigo", last: "Apaza Lima", born: "2012-10-30" },
      { key: "ximena", first: "Ximena", last: "Huamán Vela", born: "2012-07-04" },
      { key: "alonso", first: "Alonso", last: "Chambi Soto", born: "2012-01-19" },
      { key: "mariana", first: "Mariana", last: "Pari Cruz", born: "2012-12-12" },
      { key: "leonardo", first: "Leonardo", last: "Nina Vargas", born: "2012-06-06" },
      { key: "fernanda", first: "Fernanda", last: "Coila Medina", born: "2012-09-15" },
      { key: "matias", first: "Matías", last: "Laura Choque", born: "2012-04-28" },
      { key: "andrea", first: "Andrea", last: "Yucra Salas", born: "2012-02-02" },
      { key: "emiliano", first: "Emiliano", last: "Condori Paz", born: "2012-11-25" },
      { key: "micaela", first: "Micaela", last: "Gómez Ari", born: "2012-08-01" },
      { key: "ignacio", first: "Ignacio", last: "Vilca Ruiz", born: "2012-05-20" },
      { key: "paula", first: "Paula", last: "Quenta Rivas", born: "2012-10-11" },
    ],
  },
  {
    key: "sala4",
    name: "Sala de 4 años",
    gradeLabel: "4 años",
    stage: "early_years",
    tutor: "carla",
    tutorRoleLine: "su maestra",
    teachers: [],
    students: [
      { key: "thiago", first: "Thiago", last: "Quispe Torres", born: "2022-08-20" },
      { key: "luana", first: "Luana", last: "Mamani Rojas", born: "2022-05-14" },
      { key: "dylan", first: "Dylan", last: "Flores Apaza", born: "2022-09-03" },
      { key: "mia", first: "Mía", last: "Chura Vargas", born: "2022-04-22" },
      { key: "liam", first: "Liam", last: "Ticona Cruz", born: "2022-11-08" },
      { key: "zoe", first: "Zoe", last: "Calle Nina", born: "2022-07-17" },
      { key: "gabriel", first: "Gabriel", last: "Huarachi Soto", born: "2022-03-30" },
      { key: "alba", first: "Alba", last: "Ramos Lima", born: "2022-10-26" },
      { key: "iker", first: "Íker", last: "Condori Pari", born: "2022-06-09" },
      { key: "abril", first: "Abril", last: "Coaquira Salas", born: "2022-04-04" },
      { key: "bastian", first: "Bastián", last: "Velasco Ari", born: "2022-12-01" },
      { key: "ivanna", first: "Ivanna", last: "Choque Medina", born: "2022-08-13" },
      { key: "facundo", first: "Facundo", last: "Laura Ruiz", born: "2022-05-29" },
      { key: "amaia", first: "Amaia", last: "Cruz Ticona", born: "2022-07-07" },
      { key: "benjamin", first: "Benjamín", last: "Gálvez Paz", born: "2022-03-16" },
    ],
  },
  // Three sections per stage: the other six (school.ts).
  ...MORE_SECTIONS,
];

/** Global Secondary students who sign in to write their own window (E9-01). */
export const STUDENT_ACCOUNTS: { student: string; email: string }[] = [
  { student: "mateo", email: "mateo.quispe@estudiantes.example.com" },
  { student: "daniela", email: "daniela.rojas@estudiantes.example.com" },
  // Seed revision 3: the students of the Paradise Ascend scenarios (src/seed/ascend.ts).
  { student: "5b_naomi", email: "naomi.apaza@estudiantes.example.com" },
  { student: "4a_noelia", email: "noelia.chura@estudiantes.example.com" },
];

// ── Families ─────────────────────────────────────────────────────────────────────────
export interface GuardianSeed {
  key: string;
  fullName: string;
  preferredName: string;
  phone: string | null;
  email: string | null;
  whatsapp: boolean;
  children: { student: string; relationship: string; household: number; verified: boolean }[];
  /** Consent kinds this guardian has NOT granted (everything else is granted). */
  withhold?: ("imagen" | "voz" | "whatsapp" | "datos")[];
}

/** Named families from the designs plus two more (one with two households). */
export const FAMILIES: GuardianSeed[] = [
  // Familia Quispe Torres: Valentina, Mateo, Thiago. Two guardians, one household.
  {
    key: "rosa_torres",
    fullName: "Rosa Torres Mamani",
    preferredName: "Rosa",
    phone: "+51900000101",
    email: "rosa.torres@familias.example.com",
    whatsapp: true,
    children: [
      { student: "valentina", relationship: "madre", household: 1, verified: true },
      { student: "mateo", relationship: "madre", household: 1, verified: true },
      { student: "thiago", relationship: "madre", household: 1, verified: true },
    ],
  },
  {
    key: "jorge_quispe",
    fullName: "Jorge Quispe Ramos",
    preferredName: "Jorge",
    phone: "+51900000102",
    email: "jorge.quispe@familias.example.com",
    whatsapp: true,
    children: [
      { student: "valentina", relationship: "padre", household: 1, verified: true },
      { student: "mateo", relationship: "padre", household: 1, verified: true },
      { student: "thiago", relationship: "padre", household: 1, verified: true },
    ],
  },
  // Familia Ramos Huamán: no image consent for Camila; a second guardian not yet verified.
  {
    key: "milagros_huaman",
    fullName: "Milagros Huamán Ccori",
    preferredName: "Milagros",
    phone: "+51900000201",
    email: "milagros.huaman@familias.example.com",
    whatsapp: true,
    children: [{ student: "camila", relationship: "madre", household: 1, verified: true }],
    withhold: ["imagen"],
  },
  {
    key: "pedro_ramos",
    fullName: "Pedro Ramos Vilca",
    preferredName: "Pedro",
    phone: "+51900000202",
    email: null,
    whatsapp: false,
    children: [{ student: "camila", relationship: "padre", household: 1, verified: false }],
  },
  // Familia Mendoza Paredes: two households; one guardian without WhatsApp (e-mail only).
  {
    key: "carmen_paredes",
    fullName: "Carmen Paredes Luna",
    preferredName: "Carmen",
    phone: "+51900000301",
    email: "carmen.paredes@familias.example.com",
    whatsapp: true,
    children: [{ student: "bruno", relationship: "madre", household: 1, verified: true }],
  },
  {
    key: "luis_mendoza",
    fullName: "Luis Mendoza Soto",
    preferredName: "Luis",
    phone: null,
    email: "luis.mendoza@familias.example.com",
    whatsapp: false,
    children: [{ student: "bruno", relationship: "padre", household: 2, verified: true }],
    withhold: ["whatsapp"],
  },
];

/** First names for the generated guardians of every other student (one each). */
export const GUARDIAN_FIRST_NAMES = [
  "Ana",
  "Carlos",
  "Elena",
  "Raúl",
  "Gloria",
  "Víctor",
  "Patricia",
  "Hugo",
  "Silvia",
  "Óscar",
  "Mónica",
  "Javier",
  "Liliana",
  "Ernesto",
  "Roxana",
  "Alberto",
  "Norma",
  "Fredy",
  "Yolanda",
  "César",
];

// ── Curriculum ───────────────────────────────────────────────────────────────────────
export const SYLLABUS: Record<
  string,
  { area: string; bimester: number; unit: number; title: string; outcomes: string[] }[]
> = {
  "4b": [
    {
      area: "Ciencia y Tecnología",
      bimester: 2,
      unit: 3,
      title: "Medir, registrar y representar datos",
      outcomes: [
        "Mide con instrumentos y registra datos en una tabla.",
        "Representa datos en un gráfico de barras y lo explica.",
      ],
    },
    {
      area: "Matemática",
      bimester: 1,
      unit: 2,
      title: "Fracciones en situaciones cotidianas",
      outcomes: [
        "Representa fracciones con material concreto.",
        "Compara fracciones de igual denominador.",
      ],
    },
    {
      area: "Comunicación",
      bimester: 2,
      unit: 3,
      title: "Leer en voz alta y defender una idea",
      outcomes: ["Lee con fluidez un texto propio.", "Sostiene una opinión con una razón."],
    },
    {
      area: "Personal Social",
      bimester: 1,
      unit: 1,
      title: "El agua en nuestra comunidad",
      outcomes: ["Propone acciones para cuidar el agua en la escuela."],
    },
  ],
  "3a": [
    {
      area: "Desarrollo Personal · Paradise Ascend",
      bimester: 2,
      unit: 1,
      title: "Explora: profesiones de mi entorno",
      outcomes: ["Investiga una profesión hablando con quien la ejerce."],
    },
    {
      area: "Matemática",
      bimester: 2,
      unit: 2,
      title: "Funciones lineales en problemas reales",
      outcomes: ["Modela una situación con una función lineal."],
    },
    {
      area: "Comunicación",
      bimester: 2,
      unit: 2,
      title: "La entrevista",
      outcomes: ["Prepara y conduce una entrevista con preguntas abiertas."],
    },
    {
      area: "Ciencia y Tecnología",
      bimester: 2,
      unit: 3,
      title: "Energía en casa",
      outcomes: ["Mide el consumo de un aparato y propone un ahorro."],
    },
  ],
  sala4: [
    {
      area: "Ciencia",
      bimester: 2,
      unit: 2,
      title: "Cuidamos las plantas del rincón",
      outcomes: ["Cuida una planta de principio a fin."],
    },
    {
      area: "Comunicación",
      bimester: 2,
      unit: 2,
      title: "Cuento lo que hice",
      outcomes: ["Cuenta con sus palabras algo que hizo."],
    },
    {
      area: "Personal Social",
      bimester: 1,
      unit: 1,
      title: "Mi aula y mi familia",
      outcomes: ["Reconoce lo que necesitan los demás."],
    },
    {
      area: "Matemática",
      bimester: 2,
      unit: 1,
      title: "Contar y comparar",
      outcomes: ["Cuenta objetos hasta diez y compara cantidades."],
    },
  ],
  ...MORE_SYLLABUS,
};

export interface GoalSeed {
  student: string;
  question: PdpQuestion;
  text: string;
  progress: "en_inicio" | "en_desarrollo" | "consolidado";
  shared: boolean;
}

export const MAPA_GOALS: GoalSeed[] = [
  {
    student: "valentina",
    question: "oficio",
    text: "Explicar un gráfico para que todos lo entiendan",
    progress: "consolidado",
    shared: true,
  },
  {
    student: "valentina",
    question: "ser",
    text: "Pedir ayuda cuando algo me frustra",
    progress: "en_desarrollo",
    shared: true,
  },
  {
    student: "valentina",
    question: "caracter",
    text: "Cumplir mi cargo en el huerto hasta el final del bimestre",
    progress: "en_desarrollo",
    shared: false,
  },
  {
    student: "valentina",
    question: "contribucion",
    text: "Proponer una mejora para el huerto de la escuela",
    progress: "en_inicio",
    shared: false,
  },
  {
    student: "mateo",
    question: "oficio",
    text: "Hablar con tres personas que ejercen profesiones que me interesan",
    progress: "en_desarrollo",
    shared: true,
  },
  {
    student: "mateo",
    question: "caracter",
    text: "Decidir mi tiempo de estudio sin supervisión",
    progress: "en_desarrollo",
    shared: true,
  },
  {
    student: "mateo",
    question: "ser",
    text: "Contar en casa lo que me preocupa antes de que crezca",
    progress: "en_inicio",
    shared: false,
  },
  {
    student: "thiago",
    question: "ser",
    text: "Mirar lo que necesitan los demás",
    progress: "en_desarrollo",
    shared: true,
  },
  {
    student: "camila",
    question: "contribucion",
    text: "Ayudar sin hacer el trabajo del otro",
    progress: "en_desarrollo",
    shared: true,
  },
  {
    student: "bruno",
    question: "ser",
    text: "Decir cómo me siento con palabras",
    progress: "en_inicio",
    shared: false,
  },
  {
    student: "samuel",
    question: "oficio",
    text: "Escribir instrucciones que otro pueda seguir",
    progress: "en_inicio",
    shared: true,
  },
  {
    student: "daniela",
    question: "oficio",
    text: "Presentar un tema sin leer mis notas",
    progress: "en_desarrollo",
    shared: false,
  },
];

/** One Ruta de familias practice per month (March–December). */
export const RUTA_PRACTICES: { month: number; title: string; practice: string }[] = [
  {
    month: 3,
    title: "Una rutina que sea suya",
    practice:
      "Elijan juntos una tarea diaria de la casa que sea solo de su hijo o hija, y no la haga usted.",
  },
  {
    month: 4,
    title: "Escuchar sin corregir",
    practice: "Cuando le cuente algo que le costó, escuche hasta el final antes de decir nada.",
  },
  {
    month: 5,
    title: "Preguntar y esperar",
    practice:
      "Haga una pregunta abierta y espere la respuesta, aunque tarde. No la complete usted.",
  },
  {
    month: 6,
    title: "Nombrar lo que se ve",
    practice: "En lugar de «qué bien», diga lo que vio: «terminaste el dibujo aunque te cansaste».",
  },
  {
    month: 7,
    title: "Un error en la mesa",
    practice: "Cuente un error suyo de la semana y qué hizo después. Pregúntele por uno suyo.",
  },
  {
    month: 8,
    title: "Decidir con razones",
    practice: "Deje que elija algo de la semana y pídale una razón, no un permiso.",
  },
  {
    month: 9,
    title: "Un cargo en casa",
    practice: "Encárguele algo que dependa de él o de ella durante todo el mes.",
  },
  {
    month: 10,
    title: "Ayudar a alguien",
    practice: "Busquen juntos una forma de ayudar a alguien del barrio esta semana.",
  },
  {
    month: 11,
    title: "Mirar el año",
    practice: "Pregúntele qué sabe hacer hoy que en marzo no sabía.",
  },
  {
    month: 12,
    title: "Un plan para el verano",
    practice: "Hagan juntos un plan pequeño para las vacaciones y que lo dirija él o ella.",
  },
];

// ── Window copy ──────────────────────────────────────────────────────────────────────
export interface BehindSeed {
  kind: BehindKind;
  label: string;
  text: string;
  /**
   * For a `mapa` row whose label does not name the question («Su círculo · Tacna»): the
   * question of the goal the text is about, or null when it is about no recorded goal.
   */
  goal?: PdpQuestion | null;
}

export interface WindowCopy {
  week: number;
  observedDow: 1 | 2 | 3 | 4 | 5; // Monday = 1
  pdp: PdpQuestion | null;
  moment: string;
  contextLine?: string;
  childWords?: string;
  childAgreed?: boolean;
  question: string;
  guidance?: string;
  tutorLine?: string;
  behind: BehindSeed[];
  hard?: boolean;
  photo?: "valentina-graph";
  drawing?: "thiago-plant";
  childAudioSeconds?: number;
  reply?: {
    from: string;
    text?: string;
    transcript?: string;
    seconds?: number;
    acknowledged: boolean;
  };
  opened?: boolean;
}

/** Valentina, 4.º B: eleven Fridays (weeks 1–12 without the holiday week). V01, V03, V06. */
export const VALENTINA: WindowCopy[] = [
  {
    week: 1,
    observedDow: 2,
    pdp: "ser",
    moment:
      "Se presentó a la clase con tres objetos que la describen y explicó por qué eligió cada uno.",
    question: "¿Qué objeto dejaste fuera y por qué?",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Comunicación: presentarse ante el grupo con un orden claro.",
      },
    ],
    opened: true,
  },
  {
    week: 2,
    observedDow: 3,
    pdp: "contribucion",
    moment: "Propuso un turno para ordenar la biblioteca del aula y lo escribió en la pizarra.",
    question: "¿Cómo decidieron el orden de los turnos?",
    behind: [
      {
        kind: "valor",
        label: "El valor que se vio · Unión",
        text: "Pensó en un orden que fuera justo para todos.",
      },
    ],
    opened: true,
  },
  {
    week: 3,
    observedDow: 4,
    pdp: "oficio",
    moment: "Le explicó a su grupo cómo medir con la regla desde el cero y no desde el borde.",
    question: "¿Cómo te diste cuenta de que medían mal?",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Ciencia y Tecnología: medir con precisión.",
      },
    ],
    opened: true,
    reply: {
      from: "jorge_quispe",
      text: "En casa midió la mesa tres veces para enseñarnos. Gracias por contarnos.",
      acknowledged: true,
    },
  },
  {
    week: 5,
    observedDow: 2,
    pdp: "caracter",
    moment:
      "Terminó su lectura del mes antes del plazo y anotó dos palabras nuevas en su cuaderno.",
    question: "¿Qué palabras nuevas encontraste?",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Comunicación: ampliar su vocabulario a partir de la lectura.",
      },
    ],
    opened: true,
  },
  {
    week: 6,
    observedDow: 3,
    pdp: "oficio",
    moment:
      "Escribió un texto instructivo de cinco pasos para sembrar una semilla y lo probó con su grupo.",
    question: "¿Qué paso tuviste que cambiar?",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Comunicación: escribir instrucciones que otro pueda seguir.",
      },
    ],
    opened: true,
  },
  {
    week: 7,
    observedDow: 2,
    pdp: "caracter",
    moment: "Devolvió un lápiz ajeno cuando nadie la miraba.",
    question: "¿Qué pensaste cuando encontraste el lápiz?",
    behind: [
      {
        kind: "valor",
        label: "El valor que se vio · Confianza",
        text: "Hizo lo correcto sin que nadie se lo pidiera.",
      },
    ],
    opened: true,
  },
  {
    week: 8,
    observedDow: 4,
    pdp: "contribucion",
    moment: "Propuso medir cuánta agua ahorra el riego por goteo.",
    question: "¿Cómo vas a medir el agua que se ahorra?",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Personal Social: proponer acciones para cuidar el agua.",
      },
    ],
    opened: true,
  },
  {
    week: 9,
    observedDow: 5,
    pdp: "ser",
    hard: true,
    moment: "Se frustró dos veces con las fracciones y el jueves no quiso seguir.",
    contextLine: "No es grave y no es nuevo: le pasa cuando algo no le sale a la primera.",
    question: "¿Qué fue lo más difícil de esta semana?",
    guidance: "No la corrija ni le explique fracciones. Escuche.",
    behind: [
      {
        kind: "aula",
        label: "En el aula",
        text: "Paramos, respiró y el viernes retomó con material concreto. Terminó la práctica.",
      },
      {
        kind: "propuesta",
        label: "Mi propuesta",
        text: "Cuatro martes de refuerzo conmigo, de 3:10 a 3:50 p. m.",
      },
      {
        kind: "mapa",
        label: "Su Mapa Personal · Ser",
        text: "Su meta es «pedir ayuda cuando algo me frustra». El viernes la pidió.",
      },
    ],
    opened: true,
    reply: {
      from: "rosa_torres",
      text: "Aceptamos el refuerzo de los martes. En casa también le cuesta empezar.",
      acknowledged: true,
    },
  },
  {
    week: 10,
    observedDow: 1,
    pdp: "caracter",
    moment: "Asumió el cargo de registrar el riego del huerto.",
    question: "¿Qué anotas cada día en el registro?",
    behind: [
      {
        kind: "mapa",
        label: "Su Mapa Personal · Carácter",
        text: "Su meta es cumplir un cargo hasta el final. Lleva dos semanas sin faltar.",
      },
    ],
    opened: true,
  },
  {
    week: 11,
    observedDow: 3,
    pdp: "oficio",
    moment: "Leyó en voz alta su texto y defendió su idea.",
    question: "¿Qué te preguntaron tus compañeros?",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Comunicación: sostener una opinión con una razón.",
      },
    ],
    opened: true,
  },
  {
    week: 12,
    observedDow: 4,
    pdp: "oficio",
    moment:
      "Lideró a su equipo en el proyecto de la granja: midieron las plumas de los pavos reales y ella explicó el gráfico a toda la clase.",
    childWords: "Me puse nerviosa. Pero cuando vi que entendían el gráfico, se me pasó.",
    childAgreed: true,
    question: "¿Qué descubriste al medir las plumas?",
    guidance: "Pregunte y espere. No le dé la respuesta.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Ciencia y Tecnología: medir, registrar y representar datos en un gráfico.",
      },
      {
        kind: "mapa",
        label: "Su Mapa Personal · Oficio",
        text: "Su meta era «explicar un gráfico para que todos lo entiendan». Esta semana la consolidó.",
      },
      {
        kind: "valor",
        label: "El valor que se vio · Confianza",
        text: "Su equipo le encargó presentar. Ella cumplió.",
      },
    ],
    photo: "valentina-graph",
    opened: true,
    reply: {
      from: "rosa_torres",
      transcript:
        "Nos contó que la pluma más larga midió un metro cincuenta y dos. Estaba feliz, no paraba de hablar.",
      seconds: 21,
      acknowledged: false,
    },
  },
];

/** Mateo, 3.º A Global Secondary: he chooses the moment and writes it; his tutor adds a line. V05. */
export const MATEO: WindowCopy[] = [
  {
    week: 1,
    observedDow: 3,
    pdp: "ser",
    moment:
      "Esta semana elegí sentarme adelante. Me cuesta menos concentrarme, aunque al principio me daba vergüenza.",
    tutorLine: "Lo decidió él y lo sostuvo toda la semana.",
    question: "¿Qué cambió al sentarte adelante?",
    behind: [
      {
        kind: "mapa",
        label: "Su círculo · Tacna",
        text: "Se propuso decidir su lugar de estudio. Esta semana lo hizo.",
        goal: "caracter",
      },
    ],
    opened: true,
  },
  {
    week: 2,
    observedDow: 2,
    pdp: "oficio",
    moment:
      "Hice mi primera lista de profesiones que me interesan. Puse cinco y taché dos el mismo día.",
    tutorLine: "Trabajó la lista en tutoría y la explicó a su grupo.",
    question: "¿Por qué tachaste esas dos?",
    behind: [
      {
        kind: "ascend",
        label: "Paradise Ascend · 3.º, Explora",
        text: "Hacer una primera lista de profesiones y revisarla.",
      },
    ],
    opened: true,
  },
  {
    week: 3,
    observedDow: 4,
    pdp: "caracter",
    moment: "Me olvidé de entregar el informe de Ciencia y lo dije antes de que me preguntaran.",
    tutorLine: "Lo entregó al día siguiente, completo.",
    question: "¿Qué hiciste para no olvidarlo otra vez?",
    behind: [
      {
        kind: "mapa",
        label: "Su círculo · Tacna",
        text: "Decide su tiempo de estudio sin supervisión. Esta vez se le pasó y lo resolvió.",
        goal: "caracter",
      },
    ],
    opened: true,
  },
  {
    week: 5,
    observedDow: 3,
    pdp: "oficio",
    moment:
      "En Matemática armé una tabla con lo que gastamos de luz en casa. La refri es lo que más consume.",
    tutorLine: "Usó datos reales de su casa, con permiso.",
    question: "¿Qué propondrías para gastar menos?",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Matemática: modelar una situación real con una función lineal.",
      },
    ],
    opened: true,
  },
  {
    week: 6,
    observedDow: 2,
    pdp: "contribucion",
    moment:
      "Ayudé a ordenar el laboratorio después de la feria. No era mi turno, pero faltaba gente.",
    tutorLine: "Se quedó veinte minutos después de clase.",
    question: "¿Quién más se quedó a ayudar?",
    behind: [
      {
        kind: "valor",
        label: "El valor que se vio · Unión",
        text: "Vio que faltaba gente y se sumó.",
      },
    ],
    opened: true,
  },
  {
    week: 7,
    observedDow: 4,
    pdp: "oficio",
    moment:
      "Preparé ocho preguntas para una entrevista. La profesora me dijo que tres se respondían con sí o no y las cambié.",
    tutorLine: "Reescribió sus preguntas sin que nadie se lo pidiera dos veces.",
    question: "¿Cuál es tu mejor pregunta ahora?",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que aprendió",
        text: "Comunicación: preparar preguntas abiertas para una entrevista.",
      },
    ],
    opened: true,
  },
  {
    week: 8,
    observedDow: 3,
    pdp: "ser",
    moment: "Expuse en Inglés sin leer. Me trabé una vez y seguí.",
    tutorLine: "Practicó el día anterior en tutoría.",
    question: "¿Qué hiciste cuando te trabaste?",
    behind: [
      {
        kind: "mapa",
        label: "Su círculo · Tacna",
        text: "Quiere hablar en público sin leer. Esta semana lo hizo.",
        goal: null,
      },
    ],
    opened: true,
  },
  {
    week: 9,
    observedDow: 2,
    pdp: "caracter",
    moment: "Esta semana estudié con un horario que hice yo. Lo cumplí cuatro de cinco días.",
    tutorLine: "Me mostró el horario el lunes y el viernes.",
    question: "¿Qué día no funcionó y por qué?",
    behind: [
      {
        kind: "mapa",
        label: "Su círculo · Tacna",
        text: "Decide su tiempo de estudio sin supervisión. Va en desarrollo.",
        goal: "caracter",
      },
    ],
    opened: true,
  },
  {
    week: 10,
    observedDow: 4,
    pdp: "oficio",
    moment:
      "Llamé yo mismo a un ingeniero civil para pedirle una entrevista. Me dijo que sí para la próxima semana.",
    tutorLine: "Hizo la llamada desde la oficina de tutoría.",
    question: "¿Cómo te sentiste antes de llamar?",
    behind: [
      {
        kind: "ascend",
        label: "Paradise Ascend · 3.º, Explora",
        text: "Contactar a una persona que ejerce una profesión.",
      },
    ],
    opened: true,
  },
  {
    week: 11,
    observedDow: 2,
    pdp: "contribucion",
    moment:
      "Le expliqué a un compañero de primero cómo usar la biblioteca digital. Tardamos media hora.",
    tutorLine: "Lo hizo en el recreo, por su cuenta.",
    question: "¿Qué fue lo más difícil de explicar?",
    behind: [
      {
        kind: "valor",
        label: "El valor que se vio · Unión",
        text: "Dedicó su tiempo a alguien menor.",
      },
    ],
    opened: true,
  },
  {
    week: 12,
    observedDow: 3,
    pdp: "oficio",
    moment:
      "Entrevisté a un ingeniero civil para Ascend. Pensé que su trabajo era puro cálculo. Me dijo que la mitad es convencer a la gente. Eso no lo esperaba.",
    tutorLine:
      "Preparó sus preguntas solo y llegó diez minutos antes. Le falta cerrar su primer CV.",
    question: "¿Qué fue lo que no esperabas?",
    guidance: "Pregunte una vez. Si hoy no quiere hablar, déjelo: ya lo escribió.",
    behind: [
      {
        kind: "ascend",
        label: "Paradise Ascend · 3.º, Explora",
        text: "Investigar una profesión hablando con quien la ejerce.",
      },
      {
        kind: "mapa",
        label: "Su círculo · Tacna",
        text: "Decide su tiempo de estudio sin supervisión. Esta semana lo cumplió.",
        goal: "caracter",
      },
    ],
    opened: true,
  },
];

/** Thiago, Sala de 4 años: his teacher assembles it with his voice and drawing. V04. */
export const THIAGO: WindowCopy[] = [
  {
    week: 1,
    observedDow: 2,
    pdp: "ser",
    moment: "Colgó su mochila en su gancho sin ayuda, los cinco días.",
    question: "Déjele colgar su mochila en casa también.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que ya sabe hacer solo",
        text: "Ordenar sus cosas al llegar.",
      },
    ],
    opened: true,
  },
  {
    week: 2,
    observedDow: 3,
    pdp: "contribucion",
    moment: "Repartió los vasos en la hora de la lonchera y contó que eran doce.",
    question: "Pídale que ponga los vasos en la mesa de la cena.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que ya sabe hacer solo",
        text: "Contar objetos hasta doce.",
      },
    ],
    opened: true,
  },
  {
    week: 3,
    observedDow: 4,
    pdp: "ser",
    moment: "Dijo «estoy enojado» en lugar de empujar, cuando le quitaron su bloque.",
    question: "Cuando se enoje, pregúntele cómo se siente y espere.",
    behind: [
      {
        kind: "mapa",
        label: "Mi camino · su primer círculo",
        text: "Ponerle nombre a lo que siente.",
      },
    ],
    opened: true,
  },
  {
    week: 5,
    observedDow: 2,
    pdp: "oficio",
    moment: "Armó una torre de diez bloques y la contó en voz alta antes de derribarla.",
    question: "Cuenten juntos algo de la casa hasta diez.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que ya sabe hacer solo",
        text: "Contar hasta diez señalando cada objeto.",
      },
    ],
    opened: true,
  },
  {
    week: 6,
    observedDow: 3,
    pdp: "contribucion",
    moment: "Ayudó a guardar los cuentos del rincón y los ordenó por tamaño.",
    question: "Pídale que ordene sus juguetes por tamaño.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que ya sabe hacer solo",
        text: "Comparar y ordenar por tamaño.",
      },
    ],
    opened: true,
  },
  {
    week: 7,
    observedDow: 4,
    pdp: "ser",
    moment: "Contó a la clase lo que hizo el fin de semana, de principio a fin.",
    question: "Pregúntele qué hizo hoy y escuche toda la historia.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que ya sabe hacer solo",
        text: "Contar con sus palabras algo que hizo.",
      },
    ],
    opened: true,
  },
  {
    week: 8,
    observedDow: 2,
    pdp: "oficio",
    moment: "Sembró su semilla de frijol y la puso al sol sin que se lo dijeran.",
    question: "Dele una semilla y un vaso con algodón.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que ya sabe hacer solo",
        text: "Saber que una planta necesita luz.",
      },
    ],
    opened: true,
  },
  {
    week: 9,
    observedDow: 3,
    pdp: "contribucion",
    moment: "Esperó su turno en el columpio y luego se lo ofreció a un compañero.",
    question: "Jueguen algo en casa que tenga turnos.",
    behind: [
      {
        kind: "mapa",
        label: "Mi camino · su primer círculo",
        text: "Yo, mi aula y mi familia: esperar y compartir.",
      },
    ],
    opened: true,
  },
  {
    week: 10,
    observedDow: 4,
    pdp: "oficio",
    moment: "Dibujó su frijol con raíces y dijo que «las raíces toman la agüita».",
    question: "Pídale que le cuente cómo crece su frijol.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que ya sabe hacer solo",
        text: "Observar y dibujar lo que ve.",
      },
    ],
    opened: true,
  },
  {
    week: 11,
    observedDow: 2,
    pdp: "ser",
    moment: "Se puso los zapatos solo después de la clase de psicomotricidad.",
    question: "Déjele ponerse los zapatos solo, aunque tarde.",
    behind: [
      { kind: "aprendizaje", label: "Lo que ya sabe hacer solo", text: "Vestirse con poca ayuda." },
    ],
    opened: true,
  },
  {
    week: 12,
    observedDow: 3,
    pdp: "contribucion",
    moment: "Regó solo su planta y después revisó, una por una, todas las del rincón.",
    childWords: "La mía ya tomó agüita. Las otras también tenían sed.",
    question: "Dele una planta. Y no la riegue usted.",
    guidance: "A los cuatro años no hace falta una pregunta: hace falta una tarea que sea suya.",
    behind: [
      {
        kind: "aprendizaje",
        label: "Lo que ya sabe hacer solo",
        text: "Cuidar una planta de principio a fin, sin que se lo recuerden.",
      },
      {
        kind: "mapa",
        label: "Mi camino · su primer círculo",
        text: "Yo, mi aula y mi familia: empezó a mirar lo que necesitan los demás.",
      },
    ],
    drawing: "thiago-plant",
    childAudioSeconds: 8,
    opened: true,
  },
];

/** Moments for the other students (weeks 11–12), by stage. Facts, dated, no other names. */
export const POOL: Record<
  Stage,
  { moment: string; question: string; learn: string; pdp: PdpQuestion }[]
> = {
  global_primary: [
    {
      moment: "Midió tres veces la sombra del poste antes de anotar el dato.",
      question: "¿Por qué mediste tres veces?",
      learn: "Ciencia y Tecnología: medir y registrar con precisión.",
      pdp: "oficio",
    },
    {
      moment: "Reescribió su conclusión después de escuchar una objeción.",
      question: "¿Qué te hizo cambiar de idea?",
      learn: "Comunicación: argumentar y revisar un texto.",
      pdp: "oficio",
    },
    {
      moment: "Organizó el turno de riego del huerto sin que nadie se lo pidiera.",
      question: "¿Cómo decidiste a quién le tocaba?",
      learn: "Desarrollo Personal · Carácter: cumplir un cargo.",
      pdp: "caracter",
    },
    {
      moment: "Encontró su error en la tabla de datos y lo corrigió solo.",
      question: "¿Cómo te diste cuenta del error?",
      learn: "Matemática: organizar datos en tablas.",
      pdp: "oficio",
    },
    {
      moment: "Explicó con fichas por qué un medio es igual a dos cuartos.",
      question: "¿Cómo lo demostrarías con comida?",
      learn: "Matemática: representar fracciones con material concreto.",
      pdp: "oficio",
    },
    {
      moment: "Leyó su poema en voz alta y cambió el final después de leerlo.",
      question: "¿Por qué cambiaste el final?",
      learn: "Comunicación: revisar un texto propio.",
      pdp: "ser",
    },
    {
      moment: "Propuso separar los papeles del aula para reciclarlos y armó la caja.",
      question: "¿Qué pusiste primero en la caja?",
      learn: "Personal Social: cuidar el ambiente de la escuela.",
      pdp: "contribucion",
    },
    {
      moment: "Terminó la maqueta del ciclo del agua y señaló dónde se evapora.",
      question: "¿Dónde viste agua evaporarse en casa?",
      learn: "Ciencia y Tecnología: maqueta del ciclo del agua.",
      pdp: "oficio",
    },
    {
      moment: "Esperó a que todos terminaran de hablar antes de dar su idea en la asamblea.",
      question: "¿Qué idea diste en la asamblea?",
      learn: "Desarrollo Personal · Ser: escuchar a los demás.",
      pdp: "ser",
    },
    {
      moment: "Calculó cuántas semillas hacían falta para dos filas del huerto.",
      question: "¿Cómo hiciste la cuenta?",
      learn: "Matemática: multiplicar en situaciones reales.",
      pdp: "contribucion",
    },
  ],
  global_secondary: [
    {
      moment:
        "Hoy presenté mi gráfico de consumo de agua del colegio. Me preguntaron por qué subía los lunes y no lo sabía.",
      question: "¿Qué crees que pasa los lunes?",
      learn: "Ciencia y Tecnología: medir el consumo y proponer un ahorro.",
      pdp: "oficio",
    },
    {
      moment: "Entrevisté a mi tía, que es enfermera. Me sorprendió cuántas horas pasa de pie.",
      question: "¿Qué le preguntarías ahora?",
      learn: "Paradise Ascend · Explora: investigar una profesión.",
      pdp: "oficio",
    },
    {
      moment: "Resolví el problema de la función lineal de dos formas y las comparé.",
      question: "¿Cuál forma te convenció más?",
      learn: "Matemática: modelar con una función lineal.",
      pdp: "oficio",
    },
    {
      moment:
        "Me tocó moderar el debate y tuve que cortar a alguien. No me gustó, pero era el tiempo.",
      question: "¿Cómo se lo dijiste?",
      learn: "Comunicación: moderar una discusión.",
      pdp: "caracter",
    },
    {
      moment:
        "Organicé con mi grupo el reparto de tareas del proyecto. Yo me quedé con la parte que nadie quería.",
      question: "¿Por qué elegiste esa parte?",
      learn: "Desarrollo Personal · Carácter: cumplir un compromiso.",
      pdp: "caracter",
    },
    {
      moment: "Escribí mi primera carta formal para pedir una visita a una empresa.",
      question: "¿A quién le escribiste?",
      learn: "Comunicación: escribir una carta formal.",
      pdp: "contribucion",
    },
    {
      moment: "Esta semana dejé el celular fuera del cuarto al estudiar. Terminé antes.",
      question: "¿Qué hiciste con el tiempo que te sobró?",
      learn: "Desarrollo Personal · Ser: organizar su tiempo.",
      pdp: "ser",
    },
    {
      moment: "Expliqué a mi grupo cómo leer una factura de luz.",
      question: "¿Qué parte de la factura te costó entender?",
      learn: "Ciencia y Tecnología: energía en casa.",
      pdp: "contribucion",
    },
  ],
  early_years: [
    {
      moment: "Contó hasta diez los bloques de su torre señalando cada uno.",
      question: "Cuenten juntos las cucharas de la casa.",
      learn: "Contar objetos hasta diez.",
      pdp: "oficio",
    },
    {
      moment: "Guardó los colores en su caja antes de salir al patio, sin que se lo recordaran.",
      question: "Déjele guardar sus juguetes solo.",
      learn: "Ordenar sus cosas.",
      pdp: "caracter",
    },
    {
      moment: "Le alcanzó un pañuelo a un compañero que lloraba.",
      question: "Pregúntele cómo supo que su compañero estaba triste.",
      learn: "Mirar lo que necesitan los demás.",
      pdp: "contribucion",
    },
    {
      moment: "Contó en la ronda lo que desayunó, en orden.",
      question: "Pregúntele qué desayunó y escuche toda la historia.",
      learn: "Contar con sus palabras algo que hizo.",
      pdp: "ser",
    },
    {
      moment: "Regó las plantas del rincón y avisó cuando la tierra estaba seca.",
      question: "Dele una planta para que la cuide.",
      learn: "Cuidar una planta.",
      pdp: "contribucion",
    },
    {
      moment: "Se lavó las manos solo antes de la lonchera, los cinco días.",
      question: "Déjele lavarse las manos solo antes de comer.",
      learn: "Cuidar de sí mismo.",
      pdp: "ser",
    },
    {
      moment: "Separó las hojas secas de las verdes y las puso en dos montones.",
      question: "Separen juntos algo de la casa en dos grupos.",
      learn: "Clasificar por una característica.",
      pdp: "oficio",
    },
    {
      moment: "Dibujó a su familia y nombró a cada persona.",
      question: "Pídale que le cuente quién es quién en su dibujo.",
      learn: "Representar lo que conoce.",
      pdp: "ser",
    },
  ],
};

/** Week 13 (this week) in 4.º B, as on the Friday review screen (V08). */
export const CURRENT_4B: Record<
  string,
  {
    status:
      | "listo"
      | "marcado"
      | "aprobado"
      | "dificil"
      | "capturado"
      | "transcrito"
      | "borrador"
      | "sin_momento"
      | "ausente";
    moment?: string;
    question?: string;
    learn?: string;
    flag?: { check: "hecho_concreto" | "otro_estudiante"; message: string; suggestion: string };
    transcript?: string;
  }
> = {
  valentina: {
    status: "listo",
    moment:
      "El miércoles midió con su grupo la altura de las plantas del huerto y propuso anotar los datos en una tabla.",
    question: "¿Qué planta creció más y por qué?",
    learn: "Ciencia y Tecnología: medir, registrar y representar datos.",
  },
  samuel: {
    status: "marcado",
    moment: "Trabajó muy bien esta semana.",
    question: "¿Qué instrucción fue la más difícil de escribir?",
    learn: "Comunicación: escribir un texto instructivo.",
    flag: {
      check: "hecho_concreto",
      message: "Adjetivo sin hecho: «muy bien».",
      suggestion: "¿Qué hizo exactamente, qué día y con qué? Treinta segundos más bastan.",
    },
  },
  camila: {
    status: "marcado",
    moment: "Ayudó a Joaquín a terminar su maqueta cuando él se atrasó.",
    question: "¿Cómo supiste que alguien necesitaba ayuda?",
    learn: "Ciencia y Tecnología: maqueta del ciclo del agua.",
    flag: {
      check: "otro_estudiante",
      message: "Nombra a otro estudiante.",
      suggestion: "Ayudó a un compañero a terminar su maqueta cuando se atrasó.",
    },
  },
  joaquin: {
    status: "aprobado",
    moment: "Midió tres veces la sombra del poste antes de anotar el dato.",
    question: "¿Por qué mediste tres veces?",
    learn: "Ciencia y Tecnología: medir y registrar con precisión.",
  },
  ariana: {
    status: "listo",
    moment: "Reescribió su conclusión después de escuchar una objeción.",
    question: "¿Qué te hizo cambiar de idea?",
    learn: "Comunicación: argumentar y revisar un texto.",
  },
  bruno: { status: "dificil" },
  emilia: {
    status: "listo",
    moment: "Organizó el turno de riego del huerto sin que nadie se lo pidiera.",
    question: "¿Cómo decidiste a quién le tocaba?",
    learn: "Desarrollo Personal · Carácter: cumplir un cargo.",
  },
  nicolas: {
    status: "capturado",
    transcript:
      "Encontró su error en la tabla de datos y lo corrigió solo, el martes en Matemática.",
  },
  sofia: {
    status: "transcrito",
    transcript: "El lunes explicó con fichas por qué un medio es igual a dos cuartos.",
  },
  lucas: {
    status: "borrador",
    moment: "Leyó su poema en voz alta y cambió el final después de leerlo.",
    question: "¿Por qué cambiaste el final?",
    learn: "Comunicación: revisar un texto propio.",
  },
  isabella: {
    status: "listo",
    moment: "Propuso separar los papeles del aula para reciclarlos y armó la caja.",
    question: "¿Qué pusiste primero en la caja?",
    learn: "Personal Social: cuidar el ambiente de la escuela.",
  },
  gael: {
    status: "listo",
    moment: "Terminó la maqueta del ciclo del agua y señaló dónde se evapora.",
    question: "¿Dónde viste agua evaporarse en casa?",
    learn: "Ciencia y Tecnología: maqueta del ciclo del agua.",
  },
  luciana: {
    status: "listo",
    moment: "Esperó a que todos terminaran de hablar antes de dar su idea en la asamblea.",
    question: "¿Qué idea diste en la asamblea?",
    learn: "Desarrollo Personal · Ser: escuchar a los demás.",
  },
  adrian: {
    status: "listo",
    moment: "Calculó cuántas semillas hacían falta para dos filas del huerto.",
    question: "¿Cómo hiciste la cuenta?",
    learn: "Matemática: multiplicar en situaciones reales.",
  },
  renata: { status: "sin_momento" },
  fabian: { status: "sin_momento" },
  antonella: { status: "ausente" },
  santiago: {
    status: "listo",
    moment: "Explicó con fichas por qué tres cuartos es más que dos cuartos.",
    question: "¿Cómo lo explicarías con una pizza?",
    learn: "Matemática: comparar fracciones de igual denominador.",
  },
};

/** Mateo's own submission for this week (he writes it on Thursday in tutoría). */
export const MATEO_SUBMISSION = {
  moment: "Terminé mi primer CV. Me costó más la parte de «lo que sé hacer» que la de estudios.",
  question: "¿Qué pusiste en «lo que sé hacer»?",
};

// ── Family addressing and the year thread (E6, E8-02; migration 0600) ────────────────
/** How family-facing copy refers to each child ("la escribe él", "ella eligió compartirlo"). */
export const STUDENT_PRONOUNS: Record<string, "el" | "ella"> = {
  valentina: "ella",
  samuel: "el",
  camila: "ella",
  joaquin: "el",
  ariana: "ella",
  bruno: "el",
  emilia: "ella",
  nicolas: "el",
  sofia: "ella",
  lucas: "el",
  isabella: "ella",
  gael: "el",
  luciana: "ella",
  adrian: "el",
  renata: "ella",
  fabian: "el",
  antonella: "ella",
  santiago: "el",
  mateo: "el",
  daniela: "ella",
  sebastian: "el",
  valeria: "ella",
  rodrigo: "el",
  ximena: "ella",
  alonso: "el",
  mariana: "ella",
  leonardo: "el",
  fernanda: "ella",
  matias: "el",
  andrea: "ella",
  emiliano: "el",
  micaela: "ella",
  ignacio: "el",
  paula: "ella",
  thiago: "el",
  luana: "ella",
  dylan: "el",
  mia: "ella",
  liam: "el",
  zoe: "ella",
  gabriel: "el",
  alba: "ella",
  iker: "el",
  abril: "ella",
  bastian: "el",
  ivanna: "ella",
  facundo: "el",
  amaia: "ella",
  benjamin: "el",
};

/** "Lo que se repite" (V03): one approved for Valentina, one still only proposed for Mateo. */
export const THREAD_PATTERNS: {
  student: string;
  statement: string;
  detail: string;
  weeks: number[];
  approvedBy: string | null;
}[] = [
  {
    student: "valentina",
    statement: "En cuatro de once Momentos, Valentina le explica algo a alguien.",
    detail:
      "De ahí nació su meta de Oficio. Su tutora lo llevará a la conferencia que Valentina dirigirá en el IV bimestre.",
    weeks: [1, 3, 11, 12],
    approvedBy: "lucia",
  },
  {
    student: "mateo",
    statement: "En cuatro de once Momentos, Mateo decide algo por su cuenta.",
    detail: "Propuesta del sistema, todavía sin revisar por su tutor.",
    weeks: [1, 9, 10, 12],
    approvedBy: null,
  },
];

/** A delivered window withdrawn afterwards (E6-09): Bruno, week 11. */
export const WITHDRAWN = { student: "bruno", week: 11, reason: "Retirado por la tutora." } as const;
