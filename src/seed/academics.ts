/**
 * Aprendizajes and Bienestar in the fictional seed (v2 §5): the curriculum reference (real,
 * from content/curriculum), and for every seeded student plausible, fictional attendance
 * from the first school day to the day before the demo's "now", evidence entries in
 * bimesters I and II, and the bimester I results on the example scale. A few section
 * notices, all marked as examples («Fecha de ejemplo»).
 *
 * Reads the people and the calendar the rest of the seed already wrote, so it depends on
 * nothing but the tables. Deterministic (seeded rng, stable ids), batched (batch.ts), and
 * written as the system inside the seed's transaction: the database's triggers and
 * invariants run for every row. Today (the demo's Thursday) is left unrecorded so a
 * teacher can take attendance live.
 */
import type { Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { bimesterOfWeek, type Bimester } from "@/lib/academics/bimesters";
import { CURRICULUM, loadCurriculum } from "@/lib/academics/curriculum";
import { GRADING_SCALE } from "@/lib/academics/scale";
import { addDays, limaDateKey, limaInstant } from "@/lib/format";

import { insertRows } from "./batch";
import { DEMO_NOW } from "./data";
import { seedId } from "./ids";
import { rng } from "./random";

type StudentRow = {
  id: string;
  first_name: string;
  section_id: string;
  section_name: string;
  stage: Stage;
  grade_label: string;
  tutor_staff_id: string;
  tutor_name: string;
};
type WeekRow = {
  id: string;
  number: number;
  starts_on: string;
  ends_on: string;
  is_holiday: boolean;
};

/** What a teacher writes under «lo que ya puede hacer»: a fact someone could have seen. */
const WHAT: Record<"school" | "early", readonly string[]> = {
  school: [
    "Lo mostró en una tarea de clase y explicó cómo lo hizo.",
    "Lo hizo en su cuaderno sin ayuda y corrigió un error por su cuenta.",
    "Lo presentó ante su aula en una exposición breve.",
    "Lo practicó en grupo y explicó el resultado a su equipo.",
    "Lo aplicó en una actividad práctica y anotó lo que observó.",
    "Lo resolvió en la pizarra y respondió las preguntas de la clase.",
  ],
  early: [
    "Lo hizo en el juego de rincones y lo contó con sus palabras.",
    "Lo mostró en la ronda de la mañana, ante su grupo.",
    "Lo hizo con material concreto y pidió volver a hacerlo.",
    "Lo hizo en el patio, durante una actividad guiada.",
  ],
};

/** A few section notices, every one marked as an example («Fecha de ejemplo»). */
const NOTICES: readonly {
  section: string;
  kind: string;
  title: string;
  body: string;
  starts_on: string;
  ends_on?: string;
  at_time?: string;
}[] = [
  {
    section: "4.º B",
    kind: "aviso",
    title: "Reunión de aula con las familias",
    body: "En el aula de 4.º B. Dura una hora. Pueden venir uno o dos familiares.",
    starts_on: "2027-06-03",
    at_time: "18:00",
  },
  {
    section: "3.º A",
    kind: "evaluacion",
    title: "Exposiciones de Comunicación",
    body: "Cada estudiante presenta en cinco minutos el trabajo del bimestre.",
    starts_on: "2027-06-07",
    ends_on: "2027-06-08",
  },
  {
    section: "Sala de 4 años",
    kind: "actividad",
    title: "Mañana de juegos con las familias",
    body: "En el patio de Early Years, de 9:00 a 11:00 a. m.",
    starts_on: "2027-06-11",
  },
  // A second thing on the same day, for the staff agenda's «Coinciden el mismo día».
  {
    section: "3.º A",
    kind: "actividad",
    title: "Muestra de proyectos de Ciencia y Tecnología",
    body: "Cada grupo presenta su experimento en el laboratorio.",
    starts_on: "2027-06-11",
  },
  // What already happened, so «Lo que pasó» has a year behind it.
  {
    section: "4.º B",
    kind: "actividad",
    title: "Tarde de lectura en la biblioteca",
    body: "El aula leyó en voz alta y cada estudiante eligió un libro para llevar a casa.",
    starts_on: "2027-04-22",
  },
  {
    section: "3.º A",
    kind: "actividad",
    title: "Salida de estudio a la quinta escolar",
    body: "La sección midió el terreno y anotó qué se siembra en cada parte.",
    starts_on: "2027-04-29",
  },
  {
    section: "Sala de 4 años",
    kind: "actividad",
    title: "Día de los juguetes de casa",
    body: "Cada niño contó la historia de un juguete a su grupo.",
    starts_on: "2027-05-07",
  },
  {
    section: "4.º B",
    kind: "evaluacion",
    title: "Exposición de Personal Social",
    body: "Los equipos presentaron el mapa de su barrio.",
    starts_on: "2027-05-18",
    ends_on: "2027-05-19",
  },
];

/** The fixed content of this module, for the seed fingerprint (src/seed/version.ts). */
export const ACADEMIC_SEED_CONTENT = {
  what: WHAT,
  notices: NOTICES,
  scale: GRADING_SCALE,
  curriculum: CURRICULUM,
};

const SCALE_STEPS = GRADING_SCALE.levels.map((l) => l.value);

export async function seedAcademics(tx: Tx): Promise<void> {
  await loadCurriculum(tx);

  const today = limaDateKey(DEMO_NOW);
  const students = await tx.query<StudentRow>(
    `select st.id, st.first_name, st.section_id, s.name as section_name, s.stage, s.grade_label,
            s.tutor_staff_id, t.display_name as tutor_name
       from public.students st join public.sections s on s.id = st.section_id
       join public.staff t on t.id = s.tutor_staff_id
      where st.active order by s.name, st.first_name, st.id`,
  );
  const weeks = await tx.query<WeekRow>(
    `select id, number, starts_on::text as starts_on, ends_on::text as ends_on, is_holiday
       from public.weeks order by number`,
  );
  const absentWeeks = await tx.query<{ student_id: string; week_id: string }>(
    "select student_id, week_id from public.week_markers where kind = 'ausente'",
  );
  const noClassWeeks = await tx.query<{ section_id: string; week_id: string }>(
    "select section_id, week_id from public.week_markers where kind = 'sin_clases_seccion'",
  );
  const teachers = await tx.query<{ section_id: string; staff_id: string; area: string | null }>(
    "select section_id, staff_id, area from public.staff_sections where ended_at is null",
  );
  const subjects = await tx.query<{ id: string; stage: Stage; grade: number; area_key: string }>(
    "select id, stage, grade, area_key from public.curriculum_subjects order by stage, grade, position",
  );
  const statements = await tx.query<{ id: string; subject_id: string }>(
    `select id, subject_id from public.curriculum_statements
      where kind = 'puede_hacer' order by subject_id, position`,
  );

  // School days before today: Monday to Friday of school weeks that are not holidays.
  const days: { day: string; week: WeekRow }[] = [];
  for (const w of weeks) {
    if (w.is_holiday) continue;
    for (let i = 0; i < 5; i += 1) {
      const day = addDays(w.starts_on, i);
      if (day < today && day <= w.ends_on) days.push({ day, week: w });
    }
  }
  const absent = new Set(absentWeeks.map((a) => `${a.student_id}:${a.week_id}`));
  const noClass = new Set(noClassWeeks.map((a) => `${a.section_id}:${a.week_id}`));
  const recorder = (s: StudentRow, areaKey: string): string => {
    const english = teachers.find(
      (t) => t.section_id === s.section_id && areaKey === "ing" && /ingl/i.test(t.area ?? ""),
    );
    return english?.staff_id ?? s.tutor_staff_id;
  };

  // ── Attendance ────────────────────────────────────────────────────────────────────
  const attendance: Record<string, unknown>[] = [];
  for (const s of students) {
    const r = rng(`attendance:${s.id}`);
    // Some children are often a little late; most almost never.
    const late = r.chance(0.2) ? 0.08 : 0.02;
    for (const { day, week } of days) {
      if (noClass.has(`${s.section_id}:${week.id}`)) continue;
      const status = absent.has(`${s.id}:${week.id}`)
        ? "falta_justificada"
        : r.weighted({
            presente: 1 - late - 0.025,
            tardanza: late,
            falta_justificada: 0.018,
            falta: 0.007,
          });
      attendance.push({
        student_id: s.id,
        day,
        status,
        recorded_by: s.tutor_staff_id,
        recorded_at: limaInstant(day, 8, r.int(2, 25)),
      });
    }
  }
  await insertRows(
    tx,
    "attendance",
    [
      ["student_id", "uuid"],
      ["day", "date"],
      ["status", "text"],
      ["recorded_by", "uuid"],
      ["recorded_at", "timestamptz"],
    ],
    attendance,
  );

  // ── Evidence and bimester I results ────────────────────────────────────────────────
  const daysIn = (b: Bimester) => days.filter((d) => bimesterOfWeek(d.week.number) === b);
  const firstDays = daysIn(1);
  const secondDays = daysIn(2);
  const resultsAt = (() => {
    const w10 = weeks.find((w) => w.number === 10);
    return w10 ? limaInstant(w10.ends_on, 17, 30) : limaInstant(today, 8);
  })();
  const evidence: Record<string, unknown>[] = [];
  const results: Record<string, unknown>[] = [];
  for (const s of students) {
    const grade = Number(/^\s*(\d+)/.exec(s.grade_label)?.[1] ?? 0);
    const mine = subjects.filter((x) => x.stage === s.stage && x.grade === grade);
    const r = rng(`learning:${s.id}`);
    // A child's usual level on the example scale (index), varying a step by subject.
    const base = r.weighted({ 1: 0.25, 2: 0.55, 3: 0.2 });
    const what = WHAT[s.stage === "early_years" ? "early" : "school"];
    for (const subject of mine) {
      const can = statements.filter((x) => x.subject_id === subject.id);
      const by = recorder(s, subject.area_key);
      const plan: [Bimester, number][] = [
        [1, 2],
        [2, r.chance(0.7) ? 1 : 0],
      ];
      let n = 0;
      // Entries of one subject read differently: walk the phrases from a random start.
      const offset = r.int(0, what.length - 1);
      for (const [bimester, count] of plan) {
        const pool = bimester === 1 ? firstDays : secondDays;
        if (pool.length === 0) continue;
        for (let i = 0; i < count; i += 1) {
          const { day } = r.pick(pool);
          const statement = can.length ? can[Math.min(n, can.length - 1)]! : null;
          const scaled = r.chance(0.4);
          evidence.push({
            id: seedId(`evidence:${s.id}:${subject.id}:${n}`),
            student_id: s.id,
            subject_id: subject.id,
            statement_id: statement?.id ?? null,
            bimester,
            observed_on: day,
            what: what[(offset + n) % what.length]!,
            scale_id: scaled ? GRADING_SCALE.id : null,
            scale_value: scaled ? SCALE_STEPS[clampStep(Number(base) + r.int(-1, 1))]! : null,
            recorded_by: by,
            recorded_at: limaInstant(day, 15, r.int(0, 59)),
          });
          n += 1;
        }
      }
      results.push({
        student_id: s.id,
        subject_id: subject.id,
        bimester: 1,
        scale_id: GRADING_SCALE.id,
        scale_value:
          SCALE_STEPS[clampStep(Number(base) + Number(r.weighted({ "-1": 1, "0": 4, "1": 1 })))],
        note: null,
        recorded_by: by,
        recorded_at: resultsAt,
      });
    }
  }
  await insertRows(
    tx,
    "learning_evidence",
    [
      ["id", "uuid"],
      ["student_id", "uuid"],
      ["subject_id", "text"],
      ["statement_id", "text"],
      ["bimester", "smallint"],
      ["observed_on", "date"],
      ["what", "text"],
      ["scale_id", "text"],
      ["scale_value", "text"],
      ["recorded_by", "uuid"],
      ["recorded_at", "timestamptz"],
    ],
    evidence,
  );
  await insertRows(
    tx,
    "learning_results",
    [
      ["student_id", "uuid"],
      ["subject_id", "text"],
      ["bimester", "smallint"],
      ["scale_id", "text"],
      ["scale_value", "text"],
      ["note", "text"],
      ["recorded_by", "uuid"],
      ["recorded_at", "timestamptz"],
    ],
    results,
  );

  // ── A few section notices, as examples ─────────────────────────────────────────────
  const tutorOf = (name: string) => students.find((s) => s.section_name === name);
  const noticeRows = NOTICES.flatMap((n, i) => {
    const s = tutorOf(n.section);
    if (!s) return [];
    return [
      {
        id: seedId(`notice:${i}`),
        kind: n.kind,
        title: n.title,
        body: n.body,
        starts_on: n.starts_on,
        ends_on: n.ends_on ?? null,
        at_time: n.at_time ?? null,
        audience: "seccion",
        audience_section_id: s.section_id,
        created_by: s.tutor_staff_id,
        source: `Registrado por ${s.tutor_name}`,
        is_example: true,
        created_at: limaInstant(addDays(today, -3 + i), 16, 10),
      },
    ];
  });
  await insertRows(
    tx,
    "school_events",
    [
      ["id", "uuid"],
      ["kind", "text"],
      ["title", "text"],
      ["body", "text"],
      ["starts_on", "date"],
      ["ends_on", "date"],
      ["at_time", "time"],
      ["audience", "text"],
      ["audience_section_id", "uuid"],
      ["created_by", "uuid"],
      ["source", "text"],
      ["is_example", "boolean"],
      ["created_at", "timestamptz"],
    ],
    noticeRows,
  );
}

function clampStep(i: number): number {
  return Math.max(0, Math.min(SCALE_STEPS.length - 1, i));
}
