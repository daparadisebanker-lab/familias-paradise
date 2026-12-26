/**
 * The administration modules in the fictional seed (SIEWEB_REGISTER, batch 1): two
 * announcements (one from March, one waiting for leadership's approval, so a demo can approve
 * it and watch it reach the families), two conversations, the bell schedules and the
 * timetables of the three demo sections. Everything is invented and marked as an example.
 *
 * Written through the real states: the database's guards run for every row.
 */
import type { Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { limaInstant } from "@/lib/format";

import { insertRows } from "./batch";
import { seedId } from "./ids";

const ANNOUNCEMENTS = [
  {
    key: "entrada",
    kind: "comunicado",
    title: "La puerta abre a las 7:30 a. m.",
    body: "Desde el lunes, la puerta principal abre a las 7:30 a. m. Las clases empiezan a las 7:45. Si su hijo llega después, pase primero por la oficina.",
    from: "2027-03-08",
    until: "2027-03-19",
    action: null,
    writtenOn: "2027-03-04",
    approved: true,
  },
  {
    key: "talleres",
    kind: "invitacion",
    title: "Talleres de vacaciones de julio",
    body: "Dos semanas de talleres de ciencia, arte y deporte en el campus, para las tres etapas. Las inscripciones se hacen en la oficina.",
    from: "2027-05-27",
    until: "2027-06-11",
    action: { label: "Ver el calendario", href: "/calendario" },
    writtenOn: "2027-05-26",
    approved: false,
  },
] as const;

type SeedMessage = {
  by: "familia" | "lucia" | "mariela";
  at: [day: string, hour: number, minute: number];
  body: string;
  /** An internal note; `to`: only these people; `asks`: a review requested from them. */
  internal?: { to?: string[]; asks?: string };
};

const CONVERSATIONS: {
  key: string;
  student: string;
  guardian: string;
  topic: string;
  subject: string;
  invites?: { staff: string; by: string; at: [string, number, number]; history: boolean }[];
  messages: SeedMessage[];
}[] = [
  {
    key: "lectura",
    student: "valentina",
    guardian: "rosa_torres",
    topic: "aprendizaje",
    subject: "La lectura en casa",
    messages: [
      {
        by: "familia",
        at: ["2027-05-25", 19, 10],
        body: "Buenas noches. Valentina quiere leer antes de dormir, pero se cansa pronto. ¿Qué nos recomienda?",
      },
      {
        by: "lucia",
        at: ["2027-05-26", 8, 5],
        body: "Buenos días. Lean por turnos: una página ustedes y una página ella, diez minutos. ¿Les parece si lo prueban esta semana y me cuentan?",
      },
    ],
  },
  {
    key: "mananas",
    student: "camila",
    guardian: "milagros_huaman",
    topic: "bienestar",
    subject: "Las mañanas antes de entrar",
    invites: [{ staff: "mariela", by: "lucia", at: ["2027-05-26", 16, 20], history: true }],
    messages: [
      {
        by: "familia",
        at: ["2027-05-26", 15, 40],
        body: "Buenas tardes. Esta semana a Camila le cuesta despedirse en la puerta. ¿La ven tranquila durante el día?",
      },
      {
        by: "lucia",
        at: ["2027-05-26", 16, 21],
        body: "¿Puede mirar este caso antes de que yo responda? En clase la veo tranquila después de la primera hora.",
        internal: { asks: "mariela" },
      },
    ],
  },
];

type Bell = [label: string, start: string, end: string, kind?: "recreo" | "almuerzo"];
const BELLS: Record<Stage, Bell[]> = {
  early_years: [
    ["1.ª hora", "08:30", "09:15"],
    ["2.ª hora", "09:15", "10:00"],
    ["Recreo", "10:00", "10:30", "recreo"],
    ["3.ª hora", "10:30", "11:15"],
    ["4.ª hora", "11:15", "12:00"],
    ["5.ª hora", "12:00", "12:45"],
  ],
  global_primary: [
    ["1.ª hora", "07:45", "08:30"],
    ["2.ª hora", "08:30", "09:15"],
    ["3.ª hora", "09:15", "10:00"],
    ["Recreo", "10:00", "10:20", "recreo"],
    ["4.ª hora", "10:20", "11:05"],
    ["5.ª hora", "11:05", "11:50"],
    ["6.ª hora", "11:50", "12:35"],
    ["Almuerzo", "12:35", "13:10", "almuerzo"],
    ["7.ª hora", "13:10", "13:55"],
  ],
  global_secondary: [
    ["1.ª hora", "07:45", "08:30"],
    ["2.ª hora", "08:30", "09:15"],
    ["3.ª hora", "09:15", "10:00"],
    ["4.ª hora", "10:00", "10:45"],
    ["Recreo", "10:45", "11:05", "recreo"],
    ["5.ª hora", "11:05", "11:50"],
    ["6.ª hora", "11:50", "12:35"],
    ["7.ª hora", "12:35", "13:20"],
    ["Almuerzo", "13:20", "13:50", "almuerzo"],
    ["8.ª hora", "13:50", "14:35"],
  ],
};

interface PlanSeed {
  section: string;
  stage: Stage;
  grade: number;
  tutor: string;
  coordinator: string;
  /** Fixed blocks of another teacher: [weekday, bell position]. */
  english?: { teacher: string; at: [number, number][] };
  /** Weekly blocks of the tutor's courses, by area. */
  hours: Record<string, number>;
  rooms: Record<string, string>;
}

const TIMETABLES: PlanSeed[] = [
  {
    section: "4b",
    stage: "global_primary",
    grade: 4,
    tutor: "lucia",
    coordinator: "rosa",
    // prettier-ignore
    english: { teacher: "andres", at: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [1, 2], [3, 2]] },
    hours: { mat: 6, com: 6, cie: 4, per: 4, art: 4, glo: 2, tut: 2 },
    rooms: { art: "Cancha" },
  },
  {
    section: "3a",
    stage: "global_secondary",
    grade: 3,
    tutor: "diego",
    coordinator: "rosa",
    // prettier-ignore
    english: { teacher: "andres", at: [[1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [2, 2], [4, 2]] },
    hours: { mat: 7, com: 7, cie: 7, soc: 5, glo: 3, art: 3, tut: 1 },
    rooms: { cie: "Laboratorio" },
  },
  {
    section: "sala4",
    stage: "early_years",
    grade: 4,
    tutor: "carla",
    coordinator: "rosa",
    hours: { mat: 4, com: 4, lec: 3, ing: 5, cie: 2, per: 2, glo: 1, art: 4 },
    rooms: {},
  },
];

/** The first day of the school year's timetable. */
const STARTS_ON = "2027-03-08";

/** The week's blocks: the fixed ones, then the tutor's courses, spread so a day varies. Pure. */
export function planBlocks(p: PlanSeed) {
  const classes = BELLS[p.stage].flatMap((b, i) => (b[3] ? [] : [i + 1]));
  const left = { ...p.hours };
  const taken = new Set(p.english?.at.map(([d, n]) => `${d}:${n}`));
  const blocks: { weekday: number; position: number; area: string; teacher: string }[] = (
    p.english?.at ?? []
  ).map(([weekday, position]) => ({
    weekday,
    position,
    area: "ing",
    teacher: p.english!.teacher,
  }));
  for (const position of classes) {
    for (let weekday = 1; weekday <= 5; weekday += 1) {
      if (taken.has(`${weekday}:${position}`)) continue;
      const today = (area: string) =>
        blocks.filter((b) => b.weekday === weekday && b.area === area).length;
      const area = Object.keys(left)
        .filter((a) => left[a]! > 0)
        .sort((a, b) => today(a) - today(b) || left[b]! - left[a]!)[0];
      if (!area) continue;
      left[area]! -= 1;
      blocks.push({ weekday, position, area, teacher: p.tutor });
    }
  }
  return blocks;
}

/** The fixed content of this module, for the seed fingerprint (src/seed/version.ts). */
export const ADMINISTRATION_SEED_CONTENT = {
  announcements: ANNOUNCEMENTS,
  conversations: CONVERSATIONS,
  bells: BELLS,
  timetables: TIMETABLES.map((t) => ({ ...t, blocks: planBlocks(t) })),
  startsOn: STARTS_ON,
};

export interface AdministrationIds {
  staff: Record<string, string>;
  students: Record<string, string>;
  guardians: Record<string, string>;
  sections: Record<string, string>;
  schoolYear: number;
}

export async function seedAdministration(tx: Tx, ids: AdministrationIds): Promise<void> {
  const at = ([day, h, m]: [string, number, number]) => limaInstant(day, h, m).toISOString();

  for (const a of ANNOUNCEMENTS) {
    const id = seedId(`announcement:${a.key}`);
    await tx.query(
      `insert into public.announcements
         (id, kind, title, body, audience, shows_from, shows_until, action_label, action_href,
          is_example, created_by, created_at)
       values ($1, $2, $3, $4, 'todos', $5, $6, $7, $8, true, $9, $10)`,
      [
        id,
        a.kind,
        a.title,
        a.body,
        a.from,
        a.until,
        a.action?.label ?? null,
        a.action?.href ?? null,
        ids.staff.rosa,
        at([a.writtenOn, 11, 0]),
      ],
    );
    await tx.query(
      "update public.announcements set status = 'por_aprobar', submitted_at = $2 where id = $1",
      [id, at([a.writtenOn, 11, 20])],
    );
    if (a.approved)
      await tx.query(
        "update public.announcements set status = 'aprobado', approved_by = $2, approved_at = $3 where id = $1",
        [id, ids.staff.teresa, at([a.writtenOn, 15, 30])],
      );
  }

  for (const c of CONVERSATIONS) {
    const id = seedId(`conversation:${c.key}`);
    await tx.query(
      `insert into public.conversations
         (id, student_id, guardian_id, topic, subject, opened_by, created_at)
       values ($1, $2, $3, $4, $5, 'familia', $6)`,
      [
        id,
        ids.students[c.student],
        ids.guardians[c.guardian],
        c.topic,
        c.subject,
        at(c.messages[0]!.at),
      ],
    );
    for (const i of c.invites ?? [])
      await tx.query(
        `insert into public.conversation_members
           (conversation_id, staff_id, added_by, added_at, sees_from) values ($1, $2, $3, $4, $5)`,
        [id, ids.staff[i.staff], ids.staff[i.by], at(i.at), i.history ? null : at(i.at)],
      );
    for (const [n, m] of c.messages.entries())
      await tx.query(
        `insert into public.conversation_messages
           (id, conversation_id, visibility, author_guardian_id, author_staff_id, body, note_to,
            asks_staff_id, created_at)
         values ($1, $2, $3, $4, $5, $6, $7::uuid[], $8, $9)`,
        [
          seedId(`message:${c.key}:${n}`),
          id,
          m.internal ? "interna" : "familia",
          m.by === "familia" ? ids.guardians[c.guardian] : null,
          m.by === "familia" ? null : ids.staff[m.by],
          m.body,
          m.internal?.to ? `{${m.internal.to.map((k) => ids.staff[k]).join(",")}}` : null,
          m.internal?.asks ? ids.staff[m.internal.asks] : null,
          at(m.at),
        ],
      );
  }

  await insertRows(
    tx,
    "bell_periods",
    [
      ["stage", "public.stage"],
      ["school_year", "smallint"],
      ["position", "smallint"],
      ["kind", "text"],
      ["label", "text"],
      ["starts_at", "time"],
      ["ends_at", "time"],
      ["is_example", "boolean"],
    ],
    (Object.keys(BELLS) as Stage[]).flatMap((stage) =>
      BELLS[stage].map(([label, starts_at, ends_at, kind], i) => ({
        stage,
        school_year: ids.schoolYear,
        position: i + 1,
        kind: kind ?? "clase",
        label,
        starts_at,
        ends_at,
        is_example: true,
      })),
    ),
  );
  for (const t of TIMETABLES) {
    const id = seedId(`timetable:${t.section}`);
    await tx.query(
      `insert into public.timetables (id, section_id, starts_on, is_example, created_by, created_at)
       values ($1, $2, $3, true, $4, $5)`,
      [id, ids.sections[t.section], STARTS_ON, ids.staff[t.coordinator], at(["2027-03-01", 10, 0])],
    );
    await insertRows(
      tx,
      "timetable_blocks",
      [
        ["timetable_id", "uuid"],
        ["weekday", "smallint"],
        ["position", "smallint"],
        ["subject_id", "text"],
        ["teacher_staff_id", "uuid"],
        ["room", "text"],
      ],
      planBlocks(t).map((b) => ({
        timetable_id: id,
        weekday: b.weekday,
        position: b.position,
        subject_id: `${t.stage}:${t.grade}:${b.area}`,
        teacher_staff_id: ids.staff[b.teacher],
        room: t.rooms[b.area] ?? null,
      })),
    );
    await tx.query(
      `update public.timetables set status = 'publicado', published_by = $2, published_at = $3
        where id = $1`,
      [id, ids.staff[t.coordinator], at(["2027-03-02", 9, 0])],
    );
  }
}
