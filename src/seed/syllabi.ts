/**
 * Example syllabi and the example Bienestar case of the fictional seed (SIEWEB_REGISTER
 * SW-08, migrations 1005 and 1006). Invented and marked as examples: they never reach a
 * Momento's draft. Written through the real states, so the database's guards run.
 */
import type { Tx } from "@/lib/db";
import { limaInstant } from "@/lib/format";
import type { Unit } from "@/lib/syllabus/model";

import { seedId } from "./ids";

const unit = (
  title: string,
  weeks: [number, number] | null,
  can_do: string[],
  topics: string[],
  assessed: string[],
  materials: string[],
): Unit => ({
  title,
  from_week: weeks?.[0] ?? null,
  to_week: weeks?.[1] ?? null,
  can_do,
  topics,
  assessed,
  materials,
});

interface BimesterSeed {
  bimester: number;
  state: "borrador" | "en_revision" | "publicado";
  units: Unit[];
  leftover?: string;
}
const COURSES: {
  subject: string;
  teacher: string;
  reviewer: string;
  voice: string;
  bimesters: BimesterSeed[];
}[] = [
  {
    subject: "global_primary:4:mat",
    teacher: "lucia",
    reviewer: "rosa",
    voice: "Aquí un problema se dibuja, se conversa y recién después se calcula.",
    bimesters: [
      {
        bimester: 1,
        state: "publicado",
        units: [
          unit(
            "Números que caben en una ciudad",
            [1, 5],
            ["Lee, escribe y compara números hasta 99 999", "Redondea para estimar un resultado"],
            ["Valor posicional", "Redondeo"],
            ["Una estimación explicada en voz alta", "Ficha de la semana 5"],
            ["Tablero de valor posicional"],
          ),
          unit(
            "Multiplicar por dos cifras",
            [6, 10],
            ["Multiplica por dos cifras y explica cada paso"],
            ["Multiplicación", "Problemas de dos pasos"],
            ["Un problema resuelto en pareja"],
            ["Papel cuadriculado"],
          ),
        ],
      },
      {
        bimester: 2,
        state: "publicado",
        units: [
          unit(
            "Fracciones en la feria",
            [1, 5],
            [
              "Representa una fracción con material y con un dibujo",
              "Suma y resta fracciones de igual denominador",
              "Explica por qué dos fracciones valen lo mismo",
            ],
            ["Fracciones equivalentes", "Suma y resta de fracciones"],
            ["El puesto de la feria: cada grupo reparte y explica", "Ficha de la semana 5"],
            ["Regletas", "Tarjetas de fracciones"],
          ),
          unit(
            "De la fracción al decimal",
            [6, 10],
            ["Escribe décimos y centésimos como decimales", "Usa decimales con dinero y medidas"],
            ["Décimos y centésimos", "Medida y dinero"],
            ["Una lista de compras con su vuelto"],
            ["Monedas de papel", "Cinta métrica"],
          ),
        ],
      },
      {
        bimester: 3,
        state: "borrador",
        units: [
          unit(
            "Ángulos a nuestro alrededor",
            [1, 4],
            ["Mide ángulos y los clasifica"],
            ["Ángulos", "Triángulos"],
            [],
            ["Transportador"],
          ),
        ],
        leftover: "Visita al patio para buscar ángulos",
      },
    ],
  },
  {
    subject: "global_primary:4:com",
    teacher: "lucia",
    reviewer: "rosa",
    voice: "Leemos para tener algo que decir, y escribimos para que alguien nos lea.",
    bimesters: [
      {
        bimester: 2,
        state: "publicado",
        units: [
          unit(
            "Defender una idea con razones",
            [1, 6],
            ["Sostiene una opinión con dos razones", "Lee en voz alta un texto propio"],
            ["Texto argumentativo", "Conectores"],
            ["Una columna de opinión, en dos versiones"],
            ["Tres columnas de ejemplo"],
          ),
          unit(
            "Cuentos que cambian de final",
            [7, 10],
            ["Escribe otro final y mantiene la voz del cuento"],
            ["Estructura del cuento"],
            ["Lectura en círculo con preguntas de los compañeros"],
            ["Antología de cuentos del aula"],
          ),
        ],
      },
    ],
  },
  {
    subject: "global_primary:4:cie",
    teacher: "lucia",
    reviewer: "rosa",
    voice: "Primero miramos, después medimos, y al final contamos lo que no esperábamos.",
    bimesters: [
      {
        bimester: 2,
        state: "en_revision",
        units: [
          unit(
            "Medir el clima de Tacna",
            [1, 6],
            [
              "Mide temperatura y viento con instrumentos",
              "Registra datos en una tabla y los representa",
            ],
            ["Clima", "Instrumentos de medida"],
            ["Diario de datos de dos semanas"],
            ["Termómetro", "Veleta hecha en clase"],
          ),
          unit(
            "El agua que no se ve",
            [7, 10],
            ["Explica de dónde viene el agua que usa"],
            ["Ciclo del agua", "Agua subterránea"],
            ["Una maqueta con su explicación"],
            ["Recipientes transparentes", "Arena y grava"],
          ),
        ],
      },
    ],
  },
  {
    subject: "global_primary:4:ing",
    teacher: "andres",
    reviewer: "rosa",
    voice: "En esta clase se habla primero y se corrige después.",
    bimesters: [
      {
        bimester: 2,
        state: "publicado",
        units: [
          unit(
            "My town",
            [1, 5],
            [
              "Describe su barrio en inglés con cinco oraciones",
              "Pregunta y responde cómo llegar a un lugar",
            ],
            ["Places in town", "Prepositions"],
            ["Un recorrido guiado, en pareja"],
            ["Mapa del barrio"],
          ),
          unit(
            "Yesterday",
            [6, 10],
            ["Cuenta en inglés lo que hizo ayer"],
            ["Past simple"],
            ["Una entrevista corta"],
            ["Tarjetas de verbos"],
          ),
        ],
      },
    ],
  },
  {
    subject: "global_secondary:3:mat",
    teacher: "diego",
    reviewer: "rosa",
    voice: "Una función es una historia: algo cambia y otra cosa responde.",
    bimesters: [
      {
        bimester: 2,
        state: "publicado",
        units: [
          unit(
            "Funciones lineales en problemas reales",
            [1, 10],
            [
              "Modela una situación con una función lineal",
              "Interpreta la pendiente con sus palabras",
            ],
            ["Función lineal", "Pendiente e intercepto"],
            ["Un modelo propio con datos medidos por el grupo"],
            ["Hoja de cálculo"],
          ),
        ],
      },
    ],
  },
  {
    subject: "early_years:4:com",
    teacher: "carla",
    reviewer: "teresa",
    voice: "Cada niño llega con una historia, y aquí hay tiempo para contarla.",
    bimesters: [
      {
        bimester: 2,
        state: "publicado",
        units: [
          unit(
            "Cuento lo que hice",
            [1, 6],
            ["Cuenta con sus palabras algo que hizo", "Escucha hasta que el otro termina"],
            ["Relato oral"],
            ["Observación en la ronda de la mañana"],
            ["Caja de objetos de casa"],
          ),
        ],
      },
    ],
  },
  {
    subject: "early_years:4:mat",
    teacher: "carla",
    reviewer: "teresa",
    voice: "Contamos lo que tocamos.",
    bimesters: [
      {
        bimester: 2,
        state: "en_revision",
        units: [
          unit(
            "Contar y comparar",
            [1, 10],
            ["Cuenta objetos hasta diez", "Dice dónde hay más y dónde hay menos"],
            ["Cantidad", "Más que, menos que"],
            ["Observación durante el juego"],
            ["Semillas", "Cajas de huevos"],
          ),
        ],
      },
    ],
  },
];

const CASE = {
  student: "camila",
  conversation: "mananas",
  psychologist: "mariela",
  openedAt: ["2027-05-26", 17, 0] as const,
  note: "Leí la conversación con su tutora. Propongo mirar juntas cómo es la entrada esta semana antes de responder a la familia.",
  followups: [
    { on: "2027-05-28", what: "Acompañar la entrada con su tutora" },
    { on: "2027-06-04", what: "Conversar con su tutora sobre la semana" },
  ],
};

/** The fixed content of this module, for the seed fingerprint (src/seed/version.ts). */
export const SYLLABI_SEED_CONTENT = { courses: COURSES, wellbeing: CASE };

export async function seedSyllabi(
  tx: Tx,
  ids: { staff: Record<string, string>; students: Record<string, string>; schoolYear: number },
): Promise<void> {
  const at = (day: string, h: number, m = 0) => limaInstant(day, h, m).toISOString();
  /** The day each bimester's syllabus was written (two weeks before it started). */
  const written: Record<number, string> = { 1: "2027-02-22", 2: "2027-04-29", 3: "2027-05-25" };
  for (const c of COURSES) {
    const id = seedId(`syllabus:${c.subject}`);
    await tx.query(
      `insert into public.syllabi (id, subject_id, school_year, voice, is_example, created_by, created_at)
       values ($1, $2, $3, $4, true, $5, $6)`,
      [id, c.subject, ids.schoolYear, c.voice, ids.staff[c.teacher], at("2027-02-20", 9)],
    );
    for (const b of c.bimesters) {
      const bid = seedId(`syllabus:${c.subject}:${b.bimester}`);
      const day = b.state === "en_revision" ? "2027-05-26" : written[b.bimester]!;
      await tx.query(
        `insert into public.syllabus_bimesters
           (id, syllabus_id, bimester, units, leftover, is_example, written_by, created_at, updated_at)
         values ($1, $2, $3, $4::jsonb, $5, true, $6, $7, $7)`,
        [
          bid,
          id,
          b.bimester,
          JSON.stringify(b.units),
          b.leftover ?? "",
          ids.staff[c.teacher],
          at(day, 10),
        ],
      );
      if (b.state === "borrador") continue;
      await tx.query(
        `update public.syllabus_bimesters set status = 'en_revision', submitted_by = $2, submitted_at = $3
          where id = $1`,
        [bid, ids.staff[c.teacher], at(day, 16)],
      );
      if (b.state === "en_revision") continue;
      await tx.query(
        `update public.syllabus_bimesters set status = 'publicado', published_by = $2, published_at = $3
          where id = $1`,
        [bid, ids.staff[c.reviewer], at(day, 18)],
      );
    }
  }

  const caseId = seedId(`wellbeing:${CASE.student}`);
  const by = ids.staff[CASE.psychologist];
  await tx.query(
    `insert into public.wellbeing_cases (id, student_id, conversation_id, opened_by, opened_at)
     values ($1, $2, $3, $4, $5)`,
    [
      caseId,
      ids.students[CASE.student],
      seedId(`conversation:${CASE.conversation}`),
      by,
      at(...CASE.openedAt),
    ],
  );
  await tx.query(
    `insert into public.wellbeing_notes (id, case_id, author_id, body, created_at)
     values ($1, $2, $3, $4, $5)`,
    [seedId(`wellbeing:${CASE.student}:note`), caseId, by, CASE.note, at("2027-05-26", 17, 5)],
  );
  for (const f of CASE.followups)
    await tx.query(
      `insert into public.wellbeing_followups (id, case_id, due_on, what, created_by, created_at)
       values ($1, $2, $3, $4, $5, $6)`,
      [
        seedId(`wellbeing:${CASE.student}:${f.on}`),
        caseId,
        f.on,
        f.what,
        by,
        at("2027-05-26", 17, 6),
      ],
    );
}
