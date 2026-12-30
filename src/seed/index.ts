import { createHash } from "node:crypto";

import { runAsSystem, type Driver, type Tx } from "@/lib/db";
import type { PdpQuestion, Stage } from "@/lib/domain/enums";
import { addDays } from "@/lib/format";
import type { MediaStore } from "@/lib/ports/media";

import { planAscend } from "./ascend";
import { ACADEMIC_SEED_CONTENT, seedAcademics } from "./academics";
import { ADMINISTRATION_SEED_CONTENT, seedAdministration } from "./administration";
import { insertRows, withRows } from "./batch";
import { HONEST_SEED_CONTENT, seedHonest } from "./honest";
import { planProfiles, seedProfiles } from "./profiles";
import { ADMISSION_VISITS, seedAdmission } from "./admission";
import { seedSyllabi, SYLLABI_SEED_CONTENT } from "./syllabi";
import { at, sendAt, weekFriday, weekStart } from "./calendar";
import {
  CURRENT_4B,
  CURRENT_WEEK,
  FAMILIES,
  GUARDIAN_FIRST_NAMES,
  HOLIDAY_WEEK,
  MAPA_GOALS,
  MATEO,
  MATEO_SUBMISSION,
  POOL,
  RUTA_PRACTICES,
  SCHOOL_YEAR,
  SECTIONS,
  STAFF,
  STUDENT_ACCOUNTS,
  STUDENT_PRONOUNS,
  SYLLABUS,
  THIAGO,
  THREAD_PATTERNS,
  VALENTINA,
  WEEK_COUNT,
  WITHDRAWN,
  type BehindSeed,
  type GuardianSeed,
  type SectionSeed,
  type WindowCopy,
} from "./data";
import { planHistory, type PlannedBehind, type PlannedWindow } from "./history";
import { seedId } from "./ids";
import { SEED_MEDIA, writeSeedMedia } from "./media";
import { rng } from "./random";
import { MORE_GUARDIAN_NAMES, MORE_SECTIONS } from "./school";
import { SEED_VERSION } from "./version";

export { DEMO_NOW, CURRENT_WEEK } from "./data";
export { seedId } from "./ids";
export { SEED_FINGERPRINT, SEED_VERSION } from "./version";

/** The six sections added in seed revision 2 (school.ts). */
const NEW_SECTIONS = new Set(MORE_SECTIONS.map((s) => s.key));

/** Stable ids for tests and the persona switcher: SEED.students.valentina, … */
export const SEED = {
  staff: Object.fromEntries(STAFF.map((s) => [s.key, seedId(`staff:${s.key}`)])) as Record<
    string,
    string
  >,
  sections: Object.fromEntries(SECTIONS.map((s) => [s.key, seedId(`section:${s.key}`)])) as Record<
    string,
    string
  >,
  students: Object.fromEntries(
    SECTIONS.flatMap((s) => s.students.map((st) => [st.key, seedId(`student:${st.key}`)])),
  ) as Record<string, string>,
  guardians: Object.fromEntries(
    allGuardians().map((g) => [g.key, seedId(`guardian:${g.key}`)]),
  ) as Record<string, string>,
  week: (n: number) => seedId(`week:${SCHOOL_YEAR}:${n}`),
  window: (studentKey: string, week: number) => seedId(`window:${studentKey}:${week}`),
};

export interface SeedOptions {
  driver: Driver;
  media: MediaStore;
  /** Render seed images with sharp (default). Tests pass false to stay fast. */
  renderMedia?: boolean;
}

/**
 * Load the fictional seed. Idempotent: if the seed is already there it does nothing.
 * Runs in one system transaction, so a failure leaves the database untouched.
 * Windows are walked through their real states (approval records, deliveries), so the seed
 * itself exercises the database invariants. Rows go in as multi-row statements (batch.ts):
 * a few hundred round trips in all, however large the school.
 */
export async function seed(options: SeedOptions): Promise<{ seeded: boolean }> {
  await writeSeedMedia(options.media, { render: options.renderMedia });
  return runAsSystem(options.driver, "seed.demo", async (tx) => {
    const exists = await tx.maybeOne("select 1 from public.staff where id = $1", [
      SEED.staff.lucia,
    ]);
    if (exists) return { seeded: false };
    await new Seeder(tx).run();
    return { seeded: true };
  });
}

/**
 * A hash of everything the seed writes (people, calendar, curriculum, every planned window).
 * tests/db/reseed.test.ts compares it with SEED_FINGERPRINT, so changing the seed's content
 * without bumping SEED_VERSION fails: the hosted demo would otherwise keep the old data.
 */
export function seedFingerprint(): string {
  const refuse = () => {
    throw new Error("seedFingerprint: no database");
  };
  const content = {
    staff: STAFF,
    sections: SECTIONS,
    guardians: allGuardians(),
    accounts: STUDENT_ACCOUNTS,
    syllabus: SYLLABUS,
    goals: MAPA_GOALS,
    ruta: RUTA_PRACTICES,
    patterns: THREAD_PATTERNS,
    withdrawn: WITHDRAWN,
    submission: MATEO_SUBMISSION,
    ascend: planAscend(SECTIONS),
    academics: ACADEMIC_SEED_CONTENT,
    honest: HONEST_SEED_CONTENT,
    administration: ADMINISTRATION_SEED_CONTENT,
    syllabi: SYLLABI_SEED_CONTENT,
    admission: ADMISSION_VISITS,
    profiles: planProfiles(SECTIONS, allGuardians()),
    plan: new Seeder({ query: refuse, one: refuse, maybeOne: refuse }).plan(),
  };
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

// ── Helpers ──────────────────────────────────────────────────────────────────────────

export function allGuardians(): GuardianSeed[] {
  const named = new Set(FAMILIES.flatMap((f) => f.children.map((c) => c.student)));
  const generated: GuardianSeed[] = [];
  let i = 0;
  let second = 0;
  const nameCount = { madre: 0, padre: 0 };
  const nextName = (rel: "madre" | "padre") => {
    const list = MORE_GUARDIAN_NAMES[rel];
    const name = list[nameCount[rel] % list.length]!;
    nameCount[rel] += 1;
    return name;
  };
  for (const section of SECTIONS) {
    for (const st of section.students) {
      if (named.has(st.key)) continue;
      if (!NEW_SECTIONS.has(section.key)) {
        // The first three sections: one guardian each, exactly as in seed revision 1.
        const first = GUARDIAN_FIRST_NAMES[i % GUARDIAN_FIRST_NAMES.length]!;
        const surname = st.last.split(" ")[0]!;
        generated.push({
          key: `familia_${st.key}`,
          fullName: `${first} ${surname}`,
          preferredName: first,
          phone: `+519001${String(i).padStart(5, "0")}`,
          email: `familia.${st.key}@familias.example.com`,
          whatsapp: true,
          children: [
            {
              student: st.key,
              relationship: i % 2 === 0 ? "madre" : "padre",
              household: 1,
              verified: true,
            },
          ],
        });
        i += 1;
        continue;
      }
      // The newer sections: a mother or a father, and for about a quarter a second guardian.
      const r = rng(`guardians:${st.key}`);
      const [paternal, maternal] = st.last.split(" ") as [string, string];
      const rel = r.chance(0.62) ? "madre" : "padre";
      const first = nextName(rel);
      generated.push({
        key: `familia_${st.key}`,
        fullName: `${first} ${rel === "padre" ? paternal : maternal}`,
        preferredName: first,
        phone: `+519001${String(i).padStart(5, "0")}`,
        email: `familia.${st.key}@familias.example.com`,
        whatsapp: true,
        children: [{ student: st.key, relationship: rel, household: 1, verified: true }],
      });
      i += 1;
      if (r.chance(0.28)) {
        const other = rel === "madre" ? "padre" : "madre";
        const name = nextName(other);
        const whatsapp = r.chance(0.85);
        generated.push({
          key: `familia2_${st.key}`,
          fullName: `${name} ${other === "padre" ? paternal : maternal}`,
          preferredName: name,
          phone: whatsapp ? `+519002${String(second).padStart(5, "0")}` : null,
          email: `familia2.${st.key}@familias.example.com`,
          whatsapp,
          children: [
            {
              student: st.key,
              relationship: other,
              household: r.chance(0.8) ? 1 : 2,
              verified: true,
            },
          ],
          ...(whatsapp ? {} : { withhold: ["whatsapp" as const] }),
        });
        second += 1;
      }
    }
  }
  return [...FAMILIES, ...generated];
}

interface StudentInfo {
  key: string;
  id: string;
  first: string;
  pronoun: "el" | "ella";
  section: SectionSeed;
  index: number;
}

const PDP_BY_LABEL: Record<string, PdpQuestion> = {
  Ser: "ser",
  Oficio: "oficio",
  Carácter: "caracter",
  Contribución: "contribucion",
};

const learnLabel = (stage: Stage) =>
  stage === "early_years" ? "Lo que ya sabe hacer solo" : "Lo que aprendió";

class Seeder {
  private readonly students = new Map<string, StudentInfo>();
  private readonly guardians = allGuardians();
  private readonly syllabusBySection = new Map<string, { id: string; area: string }[]>();
  private readonly goals = new Map<string, { id: string; question: string }[]>();

  constructor(private readonly tx: Tx) {
    for (const section of SECTIONS) {
      section.students.forEach((st, index) =>
        this.students.set(st.key, {
          key: st.key,
          id: SEED.students[st.key]!,
          first: st.first,
          pronoun:
            st.pronoun ?? STUDENT_PRONOUNS[st.key] ?? (st.first.endsWith("a") ? "ella" : "el"),
          section,
          index,
        }),
      );
      this.syllabusBySection.set(
        section.key,
        (SYLLABUS[section.key] ?? []).map((u) => ({
          id: seedId(`syllabus:${section.key}:${u.area}:${u.unit}`),
          area: u.area,
        })),
      );
    }
    for (const [i, g] of MAPA_GOALS.entries()) {
      this.goals.set(g.student, [
        ...(this.goals.get(g.student) ?? []),
        { id: seedId(`goal:${g.student}:${i}`), question: g.question },
      ]);
    }
  }

  /** Everything the seed will write about windows, goals and markers (pure). */
  plan() {
    const history = this.history();
    return {
      goals: history.goals,
      markers: history.markers,
      windows: [...this.stories(), ...this.currentWeek(), ...history.windows],
    };
  }

  async run(): Promise<void> {
    await this.staff();
    await this.sectionsAndStudents();
    await this.calendar();
    await this.familiesAndConsents();
    const plan = this.plan();
    await this.curriculum(plan.goals);
    await this.beforeWindows();
    await this.markers(plan.markers);
    await this.windows(plan.windows);
    await this.studentAndInsights();
    await this.familyWindow();
    await this.ascend();
    await seedAcademics(this.tx);
    await seedHonest(this.tx);
    await seedAdministration(this.tx, { ...SEED, schoolYear: SCHOOL_YEAR });
    await seedSyllabi(this.tx, { ...SEED, schoolYear: SCHOOL_YEAR });
    await seedAdmission(this.tx, SEED);
    await seedProfiles(this.tx, planProfiles(SECTIONS, allGuardians()), SEED);
    await this.q(
      `insert into public.demo_seed (id, version, seeded_at) values (true, $1, now())
       on conflict (id) do update set version = excluded.version, seeded_at = excluded.seeded_at`,
      [SEED_VERSION],
    );
  }

  private q(sql: string, params: unknown[] = []) {
    return this.tx.query(sql, params);
  }

  private async staff() {
    await insertRows(
      this.tx,
      "staff",
      [
        ["id", "uuid"],
        ["display_name", "text"],
        ["role", "public.staff_role"],
      ],
      STAFF.map((s) => ({ id: SEED.staff[s.key], display_name: s.displayName, role: s.role })),
    );
    await insertRows(
      this.tx,
      "staff_private",
      [
        ["staff_id", "uuid"],
        ["full_name", "text"],
        ["email", "text"],
      ],
      STAFF.map((s) => ({ staff_id: SEED.staff[s.key], full_name: s.fullName, email: s.email })),
    );
  }

  private async sectionsAndStudents() {
    await insertRows(
      this.tx,
      "sections",
      [
        ["id", "uuid"],
        ["school_year", "integer"],
        ["stage", "public.stage"],
        ["name", "text"],
        ["grade_label", "text"],
        ["tutor_staff_id", "uuid"],
        ["tutor_title", "text"],
      ],
      SECTIONS.map((s) => ({
        id: SEED.sections[s.key],
        school_year: SCHOOL_YEAR,
        stage: s.stage,
        name: s.name,
        grade_label: s.gradeLabel,
        tutor_staff_id: SEED.staff[s.tutor],
        tutor_title: s.tutorRoleLine.replace(/^su /, ""),
      })),
    );
    await insertRows(
      this.tx,
      "staff_sections",
      [
        ["staff_id", "uuid"],
        ["section_id", "uuid"],
        ["area", "text"],
      ],
      SECTIONS.flatMap((s) =>
        s.teachers.map((t) => ({
          staff_id: SEED.staff[t.staff],
          section_id: SEED.sections[s.key],
          area: t.area,
        })),
      ),
    );
    await insertRows(
      this.tx,
      "students",
      [
        ["id", "uuid"],
        ["first_name", "text"],
        ["last_name", "text"],
        ["birth_date", "date"],
        ["section_id", "uuid"],
        ["family_pronoun", "text"],
      ],
      SECTIONS.flatMap((s) =>
        s.students.map((st) => ({
          id: SEED.students[st.key],
          first_name: st.first,
          last_name: st.last,
          birth_date: st.born,
          section_id: SEED.sections[s.key],
          family_pronoun: this.students.get(st.key)!.pronoun,
        })),
      ),
    );
    await insertRows(
      this.tx,
      "student_accounts",
      [
        ["student_id", "uuid"],
        ["email", "text"],
      ],
      STUDENT_ACCOUNTS.map((a) => ({ student_id: SEED.students[a.student], email: a.email })),
    );
  }

  private async calendar() {
    await insertRows(
      this.tx,
      "weeks",
      [
        ["id", "uuid"],
        ["school_year", "integer"],
        ["number", "smallint"],
        ["starts_on", "date"],
        ["ends_on", "date"],
        ["capture_closes_at", "timestamptz"],
        ["send_at", "timestamptz"],
        ["is_holiday", "boolean"],
        ["holiday_label", "text"],
      ],
      Array.from({ length: WEEK_COUNT }, (_, i) => {
        const n = i + 1;
        const holiday = n === HOLIDAY_WEEK.number;
        return {
          id: SEED.week(n),
          school_year: SCHOOL_YEAR,
          number: n,
          starts_on: weekStart(n),
          ends_on: weekFriday(n),
          capture_closes_at: at(weekFriday(n), 15),
          send_at: sendAt(n),
          is_holiday: holiday,
          holiday_label: holiday ? HOLIDAY_WEEK.label : null,
        };
      }),
    );
    await insertRows(
      this.tx,
      "ruta_practices",
      [
        ["id", "uuid"],
        ["school_year", "integer"],
        ["month", "smallint"],
        ["title", "text"],
        ["practice", "text"],
      ],
      RUTA_PRACTICES.map((r) => ({
        id: seedId(`ruta:${r.month}`),
        school_year: SCHOOL_YEAR,
        month: r.month,
        title: r.title,
        practice: r.practice,
      })),
    );
  }

  private async familiesAndConsents() {
    const kinds = ["datos", "imagen", "voz", "whatsapp"] as const;
    await insertRows(
      this.tx,
      "consent_documents",
      [
        ["kind", "public.consent_kind"],
        ["version", "text"],
        ["title", "text"],
        ["body", "text"],
        ["effective_from", "date"],
      ],
      kinds.map((kind) => ({
        kind,
        version: "1.0",
        title: `Borrador de prueba · consentimiento de ${kind}`,
        body: "Texto de prueba con datos ficticios. El texto real lo redacta y aprueba la asesoría legal (L-02) antes de usar datos reales.",
        effective_from: "2027-02-01",
      })),
    );
    const gs = this.guardians;
    await insertRows(
      this.tx,
      "guardians",
      [
        ["id", "uuid"],
        ["full_name", "text"],
        ["preferred_name", "text"],
      ],
      gs.map((g) => ({
        id: SEED.guardians[g.key],
        full_name: g.fullName,
        preferred_name: g.preferredName,
      })),
    );
    await insertRows(
      this.tx,
      "guardian_contacts",
      [
        ["guardian_id", "uuid"],
        ["phone_e164", "text"],
        ["email", "text"],
        ["whatsapp_opt_in_at", "timestamptz"],
      ],
      gs.map((g) => ({
        guardian_id: SEED.guardians[g.key],
        phone_e164: g.phone,
        email: g.email,
        whatsapp_opt_in_at: g.whatsapp ? at("2027-02-15", 9) : null,
      })),
    );
    await insertRows(
      this.tx,
      "guardian_students",
      [
        ["guardian_id", "uuid"],
        ["student_id", "uuid"],
        ["relationship", "text"],
        ["household", "smallint"],
        ["verified_by_staff_id", "uuid"],
        ["verified_at", "timestamptz"],
        ["created_at", "timestamptz"],
      ],
      gs.flatMap((g) =>
        g.children.map((c) => ({
          guardian_id: SEED.guardians[g.key],
          student_id: SEED.students[c.student],
          relationship: c.relationship,
          household: c.household,
          verified_by_staff_id: c.verified ? SEED.staff.karen : null,
          verified_at: c.verified ? at("2027-02-20", 10) : null,
          // The demo clock, not the real one: the admin «vínculos» screen shows this date.
          created_at: c.verified ? at("2027-02-18", 9) : at("2027-05-25", 18),
        })),
      ),
    );
    await insertRows(
      this.tx,
      "consents",
      [
        ["guardian_id", "uuid"],
        ["student_id", "uuid"],
        ["kind", "public.consent_kind"],
        ["version", "text"],
        ["granted_at", "timestamptz"],
      ],
      gs.flatMap((g) =>
        g.children
          .filter((c) => c.verified)
          .flatMap((c) =>
            kinds
              .filter((kind) => !g.withhold?.includes(kind))
              .filter((kind) => kind !== "whatsapp" || g.whatsapp)
              .map((kind) => ({
                guardian_id: SEED.guardians[g.key],
                student_id: SEED.students[c.student],
                kind,
                version: "1.0",
                granted_at: at("2027-02-15", 9),
              })),
          ),
      ),
    );
    // History: a revoked and re-granted consent (Jorge, image, for Mateo).
    const jorge = SEED.guardians.jorge_quispe!;
    await this.q(
      "update public.consents set revoked_at = $3 where guardian_id = $1 and student_id = $2 and kind = 'imagen'",
      [jorge, SEED.students.mateo, at("2027-03-10", 18)],
    );
    await this.q(
      "insert into public.consents (guardian_id, student_id, kind, version, granted_at) values ($1, $2, 'imagen', '1.0', $3)",
      [jorge, SEED.students.mateo, at("2027-03-12", 8)],
    );
  }

  private async curriculum(generatedGoals: ReturnType<typeof planHistory>["goals"]) {
    await insertRows(
      this.tx,
      "syllabus_units",
      [
        ["id", "uuid"],
        ["section_id", "uuid"],
        ["area", "text"],
        ["bimester", "smallint"],
        ["unit", "smallint"],
        ["title", "text"],
        ["outcomes", "jsonb"],
      ],
      SECTIONS.flatMap((section) =>
        (SYLLABUS[section.key] ?? []).map((u) => ({
          id: seedId(`syllabus:${section.key}:${u.area}:${u.unit}`),
          section_id: SEED.sections[section.key],
          area: u.area,
          bimester: u.bimester,
          unit: u.unit,
          title: u.title,
          outcomes: u.outcomes.map((text, i) => ({
            code: `${section.key.toUpperCase()}-${u.unit}-${i + 1}`,
            text,
          })),
        })),
      ),
    );
    await insertRows(
      this.tx,
      "mapa_goals",
      [
        ["id", "uuid"],
        ["student_id", "uuid"],
        ["question", "public.pdp_question"],
        ["text", "text"],
        ["progress", "text"],
        ["bimester", "smallint"],
        ["shared_with_family", "boolean"],
      ],
      [
        ...MAPA_GOALS.map((g, i) => ({
          id: seedId(`goal:${g.student}:${i}`),
          student_id: SEED.students[g.student],
          question: g.question,
          text: g.text,
          progress: g.progress,
          bimester: 2,
          shared_with_family: g.shared,
        })),
        ...generatedGoals.map((g) => ({
          id: g.id,
          student_id: SEED.students[g.student],
          question: g.question,
          text: g.text,
          progress: g.progress,
          bimester: 2,
          shared_with_family: g.shared,
        })),
      ],
    );
  }

  // ── Windows: planned in memory, written in phases ─────────────────────────────────

  private sourceRef(student: StudentInfo, b: BehindSeed): string | null {
    if (b.kind === "aprendizaje" || b.kind === "ascend") {
      const units = this.syllabusBySection.get(student.section.key) ?? [];
      const unit = units.find((u) => b.text.startsWith(u.area.split(" · ")[0]!)) ?? units[0];
      return unit ? `syllabus:${unit.id}` : null;
    }
    if (b.kind === "mapa") {
      const goals = this.goals.get(student.key) ?? [];
      // A label that names no question («Su círculo · Tacna») says which goal in `goal`.
      if (b.goal !== undefined) {
        const goal = b.goal ? goals.find((g) => g.question === b.goal) : undefined;
        return goal ? `mapa:${goal.id}` : null;
      }
      const q = /Ser|Oficio|Carácter|Contribución/.exec(b.label)?.[0];
      const goal = goals.find((g) => g.question === PDP_BY_LABEL[q ?? ""]) ?? goals[0];
      return goal ? `mapa:${goal.id}` : null;
    }
    return null;
  }

  private behind(student: StudentInfo, rows: BehindSeed[]): PlannedBehind[] {
    return rows.map((b) => ({
      kind: b.kind,
      label: b.label,
      text: b.text,
      ref: this.sourceRef(student, b),
    }));
  }

  /** The hand-written years (Valentina, Mateo, Thiago): unchanged from seed revision 1. */
  private stories(): PlannedWindow[] {
    const plan = (key: string, copy: WindowCopy, draftedBy: "pipeline" | "student") => {
      const student = this.students.get(key)!;
      const tutor = student.section.tutor;
      const friday = weekFriday(copy.week);
      const send = sendAt(copy.week);
      const r = copy.reply;
      const w: PlannedWindow = {
        student: key,
        week: copy.week,
        hard: Boolean(copy.hard),
        status: copy.hard ? "dificil" : "listo",
        draftedBy: copy.hard ? "staff" : draftedBy,
        observedOn: addDays(weekStart(copy.week), copy.observedDow - 1),
        pdp: copy.pdp,
        moment: copy.moment,
        contextLine: copy.contextLine ?? null,
        childWords: copy.childWords ?? null,
        childAgreed: copy.childAgreed ?? false,
        childAudio: copy.childAudioSeconds
          ? { path: SEED_MEDIA.thiagoVoice, seconds: copy.childAudioSeconds }
          : null,
        photo:
          copy.photo === "valentina-graph"
            ? {
                path: SEED_MEDIA.valentinaGraph,
                alt: "Gráfico de barras dibujado a mano con la medida de cuatro plumas de pavo real.",
              }
            : null,
        drawing:
          copy.drawing === "thiago-plant"
            ? {
                path: SEED_MEDIA.thiagoPlant,
                alt: "Dibujo de una planta en una maceta, con gotas de agua al lado.",
              }
            : null,
        question: copy.question,
        guidance: copy.guidance ?? null,
        tutorLine: copy.tutorLine ?? null,
        behind: this.behind(student, copy.behind),
        approval: { by: tutor, at: at(friday, 14, 40), as: "tutor", bulk: false },
        deliverAt: send,
        openedAt: copy.opened ? new Date(send.getTime() + 3 * 3_600_000) : null,
        reply: r
          ? {
              from: r.from,
              text: r.text ?? null,
              transcript: r.transcript ?? null,
              seconds: r.seconds ?? null,
              audioPath: r.transcript ? `seed/respuestas/${copy.week}-${r.from}.wav` : null,
              at: new Date(send.getTime() + 5 * 3_600_000),
              ackBy: r.acknowledged ? tutor : null,
              ackAt: r.acknowledged ? at(addDays(friday, 3), 8, 15) : null,
              reminderAt: null,
            }
          : null,
        referral: copy.hard
          ? { by: tutor, at: at(friday, 12), ackBy: "mariela", ackAt: at(addDays(friday, 3), 9) }
          : null,
      };
      return w;
    };
    return [
      ...VALENTINA.map((c) => plan("valentina", c, "pipeline")),
      ...MATEO.map((c) => plan("mateo", c, "student")),
      ...THIAGO.map((c) => plan("thiago", c, "pipeline")),
    ];
  }

  /** The POOL moment the first 3.º A and Sala de 4 años students have this week. */
  private poolMoment(student: StudentInfo) {
    const pool = POOL[student.section.stage];
    return pool[(student.index + CURRENT_WEEK) % pool.length]!;
  }

  /** The week in progress for the first three sections (V08): unchanged from revision 1. */
  private currentWeek(): PlannedWindow[] {
    const week = CURRENT_WEEK;
    const out: PlannedWindow[] = [];
    const empty = (key: string, status: PlannedWindow["status"]): PlannedWindow => ({
      student: key,
      week,
      hard: false,
      status,
      draftedBy: null,
      observedOn: null,
      pdp: null,
      moment: null,
      question: null,
      behind: [],
    });
    const capture = (staff: string, transcript: string | null, audio: boolean) => ({
      staff,
      createdAt: null,
      audio,
      seconds: audio ? 24 : null,
      transcript,
      transcribedAt: transcript ? at(addDays(weekStart(week), 2), 11) : null,
      observedOn: addDays(weekStart(week), 2),
    });

    // 4.º B: every state of the Friday review.
    for (const [key, c] of Object.entries(CURRENT_4B)) {
      if (c.status === "ausente" || c.status === "sin_momento") {
        out.push(empty(key, "sin_momento"));
        continue;
      }
      if (c.status === "dificil") {
        out.push({
          ...empty(key, "dificil"),
          hard: true,
          draftedBy: "staff",
          referral: { by: "lucia", at: at("2027-05-26", 13), ackBy: null, ackAt: null },
        });
        continue;
      }
      const capturer = key === "ariana" ? "andres" : "lucia";
      const transcript = c.transcript ?? c.moment ?? null;
      if (c.status === "capturado" || c.status === "transcrito") {
        out.push({
          ...empty(key, c.status),
          capture: capture(capturer, c.status === "capturado" ? null : transcript, true),
        });
        continue;
      }
      const initial = c.status === "aprobado" ? "listo" : c.status;
      out.push({
        student: key,
        week,
        hard: false,
        status: initial,
        draftedBy: "pipeline",
        observedOn: addDays(weekStart(week), 2),
        pdp: "oficio",
        moment: c.moment ?? null,
        question: c.question ?? null,
        behind: c.learn
          ? [
              {
                kind: "aprendizaje",
                label: "Lo que aprendió",
                text: c.learn,
                ref: this.sourceRef(this.students.get(key)!, {
                  kind: "aprendizaje",
                  label: "Lo que aprendió",
                  text: c.learn,
                }),
              },
            ]
          : [],
        capture: capture(capturer, transcript, false),
        runs:
          initial === "borrador"
            ? []
            : [{ outcome: initial === "marcado" ? "marcado" : "listo", createdAt: null }],
        flag: c.flag ? { ...c.flag, createdAt: null, resolvedAt: null, resolvedBy: null } : null,
        approval:
          c.status === "aprobado"
            ? { by: "lucia", at: at("2027-05-27", 9), as: "tutor", bulk: false }
            : null,
      });
    }

    // 3.º A: Mateo wrote his own moment (the submission is inserted in beforeWindows).
    const mateo = this.students.get("mateo")!;
    out.push({
      student: "mateo",
      week,
      hard: false,
      status: "borrador",
      draftedBy: "student",
      observedOn: addDays(weekStart(week), 3),
      pdp: "oficio",
      moment: MATEO_SUBMISSION.moment,
      question: MATEO_SUBMISSION.question,
      behind: this.behind(mateo, [
        {
          kind: "ascend",
          label: "Paradise Ascend · 3.º, Explora",
          text: "Preparar un primer CV con lo que sabe hacer.",
        },
      ]),
    });

    // Everyone else in 3.º A and the Sala de 4 años: some ready, some without a moment yet.
    for (const student of this.students.values()) {
      if (!["3a", "sala4"].includes(student.section.key) || student.key === "mateo") continue;
      if (student.key === "thiago") {
        out.push({ ...empty("thiago", "capturado"), capture: capture("carla", null, true) });
        continue;
      }
      if (student.index % 3 === 0) {
        out.push(empty(student.key, "sin_momento"));
        continue;
      }
      const p = this.poolMoment(student);
      const gs = student.section.stage === "global_secondary";
      const b: BehindSeed = {
        kind: "aprendizaje",
        label: learnLabel(student.section.stage),
        text: p.learn,
      };
      out.push({
        student: student.key,
        week,
        hard: false,
        status: "listo",
        draftedBy: gs ? "student" : "pipeline",
        observedOn: addDays(weekStart(week), 1),
        pdp: p.pdp,
        moment: p.moment,
        question: p.question,
        behind: this.behind(student, [b]),
        capture: capture(student.section.tutor, p.moment, false),
        runs: gs ? [] : [{ outcome: "listo", createdAt: null }],
      });
    }
    return out;
  }

  /** The generated years and the newer sections' week in progress (history.ts). */
  private history() {
    const currentMoments = new Map<string, string>();
    for (const [key, c] of Object.entries(CURRENT_4B)) {
      const text = c.moment ?? c.transcript;
      if (text) currentMoments.set(key, text);
    }
    for (const student of this.students.values()) {
      if (["3a", "sala4"].includes(student.section.key) && student.index % 3 !== 0) {
        currentMoments.set(student.key, this.poolMoment(student).moment);
      }
    }
    return planHistory({
      students: [...this.students.values()].map((s) => ({
        key: s.key,
        first: s.first,
        pronoun: s.pronoun,
        section: s.section,
        guardians: this.guardians
          .filter((g) => g.children.some((c) => c.student === s.key && c.verified))
          .map((g) => g.key),
      })),
      skip: new Set(["valentina", "mateo", "thiago", "samuel"]),
      currentMoments,
      // Bruno's week 11 is withdrawn after delivery and his week 12 takes a test reply;
      // Camila's week 12 stays without a reply (the reply screens' examples).
      force: new Set([`${WITHDRAWN.student}:${WITHDRAWN.week}`, "bruno:12"]),
      noReply: new Set(["bruno:11", "bruno:12", "camila:12"]),
      noHard: new Set(["bruno"]),
      currentWeekSections: NEW_SECTIONS,
    });
  }

  private async beforeWindows() {
    const week = CURRENT_WEEK;
    // 3.º A: the coordinator is delegated to approve this week; Mateo's submission.
    await this.q(
      "insert into public.approval_delegations (section_id, week_id, delegate_staff_id, granted_by, granted_at) values ($1, $2, $3, $4, $5)",
      [
        SEED.sections["3a"],
        SEED.week(week),
        SEED.staff.rosa,
        SEED.staff.diego,
        at("2027-05-24", 8),
      ],
    );
    await this.q(
      "insert into public.student_submissions (student_id, week_id, moment, question, share_with_family, status) values ($1, $2, $3, $4, true, 'enviado')",
      [SEED.students.mateo, SEED.week(week), MATEO_SUBMISSION.moment, MATEO_SUBMISSION.question],
    );
  }

  private async markers(generated: ReturnType<typeof planHistory>["markers"]) {
    const rows = [
      {
        week_id: SEED.week(CURRENT_WEEK),
        kind: "ausente",
        student_id: SEED.students.antonella,
        section_id: null,
        note: "Ausente toda la semana.",
        created_by: SEED.staff.lucia,
        created_at: null,
      },
      ...generated.map((m) => ({
        week_id: SEED.week(m.week),
        kind: m.kind,
        student_id: m.student ? SEED.students[m.student] : null,
        section_id: m.section ? SEED.sections[m.section] : null,
        note: m.note,
        created_by: SEED.staff[m.by],
        created_at: m.createdAt,
      })),
    ];
    await insertRows(
      this.tx,
      "week_markers",
      [
        ["week_id", "uuid"],
        ["kind", "public.week_marker_kind"],
        ["student_id", "uuid"],
        ["section_id", "uuid"],
        ["note", "text"],
        ["created_by", "uuid"],
        ["created_at", "timestamptz", "now()"],
      ],
      rows,
    );
  }

  private async windows(plans: PlannedWindow[]) {
    const tx = this.tx;
    const id = (p: PlannedWindow) => SEED.window(p.student, p.week);
    const captureId = (p: PlannedWindow) => seedId(`capture:${p.student}:${p.week}`);
    const info = (p: PlannedWindow) => this.students.get(p.student)!;
    const staff = (key: string) => SEED.staff[key]!;
    const idRows = (list: PlannedWindow[], time: (p: PlannedWindow) => Date | null | undefined) =>
      list.map((p) => ({ id: id(p), at: time(p) ?? null }));

    // 1. Captures, then the windows built from them, then what sits behind each window.
    await insertRows(
      tx,
      "captures",
      [
        ["id", "uuid"],
        ["student_id", "uuid"],
        ["staff_id", "uuid"],
        ["week_id", "uuid"],
        ["client_capture_id", "text"],
        ["audio_path", "text"],
        ["audio_seconds", "numeric"],
        ["transcript", "text"],
        ["transcribed_at", "timestamptz"],
        ["observed_on", "date"],
        ["created_at", "timestamptz", "now()"],
      ],
      plans
        .filter((p) => p.capture)
        .map((p) => ({
          id: captureId(p),
          student_id: info(p).id,
          staff_id: staff(p.capture!.staff),
          week_id: SEED.week(p.week),
          client_capture_id: `seed-${p.student}-${p.week}`,
          audio_path: p.capture!.audio ? `seed/capturas/${p.student}-sem${p.week}.wav` : null,
          audio_seconds: p.capture!.seconds,
          transcript: p.capture!.transcript,
          transcribed_at: p.capture!.transcribedAt,
          observed_on: p.capture!.observedOn,
          created_at: p.capture!.createdAt,
        })),
    );
    await insertRows(
      tx,
      "windows",
      [
        ["id", "uuid"],
        ["student_id", "uuid"],
        ["week_id", "uuid"],
        ["stage_variant", "public.stage_variant"],
        ["status", "public.window_status"],
        ["drafted_by", "public.drafted_by"],
        ["capture_id", "uuid"],
        ["moment", "text"],
        ["context_line", "text"],
        ["child_words", "text"],
        ["child_agreed_to_share", "boolean"],
        ["child_audio_path", "text"],
        ["child_audio_seconds", "numeric"],
        ["photo_path", "text"],
        ["photo_alt", "text"],
        ["drawing_path", "text"],
        ["drawing_alt", "text"],
        ["question", "text"],
        ["question_guidance", "text"],
        ["tutor_line", "text"],
        ["ruta_practice_id", "uuid"],
        ["pdp_question", "public.pdp_question"],
        ["author_staff_id", "uuid"],
        ["observed_on", "date"],
      ],
      plans.map((p) => {
        const s = info(p);
        const month = Number(weekFriday(p.week).slice(5, 7));
        return {
          id: id(p),
          student_id: s.id,
          week_id: SEED.week(p.week),
          stage_variant: p.hard ? "dificil" : s.section.stage,
          status: p.status,
          drafted_by: p.draftedBy,
          capture_id: p.capture ? captureId(p) : null,
          moment: p.moment,
          context_line: p.contextLine ?? null,
          child_words: p.childWords ?? null,
          child_agreed_to_share: p.childAgreed ?? false,
          child_audio_path: p.childAudio?.path ?? null,
          child_audio_seconds: p.childAudio?.seconds ?? null,
          photo_path: p.photo?.path ?? null,
          photo_alt: p.photo?.alt ?? null,
          drawing_path: p.drawing?.path ?? null,
          drawing_alt: p.drawing?.alt ?? null,
          question: p.question,
          question_guidance: p.guidance ?? null,
          tutor_line: p.tutorLine ?? null,
          ruta_practice_id: p.moment && !p.hard ? seedId(`ruta:${month}`) : null,
          pdp_question: p.pdp,
          author_staff_id: p.moment ? staff(s.section.tutor) : null,
          observed_on: p.observedOn,
        };
      }),
    );
    await insertRows(
      tx,
      "window_behind",
      [
        ["window_id", "uuid"],
        ["position", "smallint"],
        ["kind", "public.behind_kind"],
        ["label", "text"],
        ["text", "text"],
        ["source_ref", "text"],
      ],
      plans.flatMap((p) =>
        p.behind.map((b, i) => ({
          window_id: id(p),
          position: i + 1,
          kind: b.kind,
          label: b.label,
          text: b.text,
          source_ref: b.ref,
        })),
      ),
    );

    // 2. Checks and drafting runs.
    await insertRows(
      tx,
      "window_flags",
      [
        ["window_id", "uuid"],
        ["check", "public.window_check"],
        ["message", "text"],
        ["suggestion", "text"],
        ["created_at", "timestamptz", "now()"],
        ["resolved_at", "timestamptz"],
        ["resolved_by", "uuid"],
      ],
      plans
        .filter((p) => p.flag)
        .map((p) => ({
          window_id: id(p),
          check: p.flag!.check,
          message: p.flag!.message,
          suggestion: p.flag!.suggestion,
          created_at: p.flag!.createdAt,
          resolved_at: p.flag!.resolvedAt,
          resolved_by: p.flag!.resolvedBy ? staff(p.flag!.resolvedBy) : null,
        })),
    );
    await insertRows(
      tx,
      "draft_runs",
      [
        ["window_id", "uuid"],
        ["capture_id", "uuid"],
        ["prompt_version", "text"],
        ["model", "text"],
        ["input_tokens", "integer"],
        ["output_tokens", "integer"],
        ["cost_usd_micros", "bigint"],
        ["latency_ms", "integer"],
        ["transcribe_ms", "integer"],
        ["outcome", "text"],
        ["created_at", "timestamptz", "now()"],
      ],
      plans.flatMap((p) =>
        (p.runs ?? []).map((run) => ({
          window_id: id(p),
          capture_id: p.capture ? captureId(p) : null,
          prompt_version: "fixture-1",
          model: "fixture",
          input_tokens: 0,
          output_tokens: 0,
          cost_usd_micros: 0,
          latency_ms: 40,
          transcribe_ms: 25,
          outcome: run.outcome,
          created_at: run.createdAt,
        })),
      ),
    );

    // 3. Approvals: the content hash is computed by the database from what is stored, as
    //    the review screen does, then the windows move through their states in order.
    const approved = plans.filter((p) => p.approval);
    await withRows(
      tx,
      [
        ["window_id", "uuid"],
        ["approved_by", "uuid"],
        ["approved_as", "text"],
        ["bulk", "boolean"],
        ["approved_at", "timestamptz"],
      ],
      approved.map((p) => ({
        window_id: id(p),
        approved_by: staff(p.approval!.by),
        approved_as: p.approval!.as,
        bulk: p.approval!.bulk,
        approved_at: p.approval!.at,
      })),
      (
        rs,
      ) => `insert into public.approvals (window_id, content_hash, approved_by, approved_as, bulk, approved_at)
               select r.window_id, app.window_content_hash(w), r.approved_by, r.approved_as, r.bulk, r.approved_at
                 from ${rs} join public.windows w on w.id = r.window_id`,
    );
    const status = async (
      list: PlannedWindow[],
      to: string,
      column: string | null,
      time: (p: PlannedWindow) => Date | null | undefined,
    ) =>
      withRows(
        tx,
        [
          ["id", "uuid"],
          ["at", "timestamptz"],
        ],
        idRows(list, time),
        (rs) =>
          `update public.windows w set status = '${to}'${column ? `, ${column} = r.at` : ""} from ${rs} where w.id = r.id`,
      );
    await status(approved, "aprobado", null, () => null);
    const delivered = plans.filter((p) => p.deliverAt);
    await status(delivered, "programado", "scheduled_for", (p) => p.deliverAt);
    await insertRows(
      tx,
      "deliveries",
      [
        ["window_id", "uuid"],
        ["guardian_id", "uuid"],
        ["channel", "public.channel"],
        ["status", "public.delivery_status"],
        ["provider_id", "text"],
        ["attempted_at", "timestamptz"],
      ],
      delivered.flatMap((p) =>
        this.guardians
          .filter((g) => g.children.some((c) => c.student === p.student && c.verified))
          .map((g) => ({
            window_id: id(p),
            guardian_id: SEED.guardians[g.key],
            channel: g.whatsapp && !g.withhold?.includes("whatsapp") ? "whatsapp" : "email",
            status: "entregado",
            provider_id: `seed:${id(p).slice(0, 8)}:${g.key}`,
            attempted_at: p.deliverAt,
          })),
      ),
    );
    await status(delivered, "entregado", "delivered_at", (p) => p.deliverAt);
    await status(
      delivered.filter((p) => p.openedAt),
      "abierto",
      "opened_at",
      (p) => p.openedAt,
    );

    // 4. What families said back, and what happened next.
    const replied = plans.filter((p) => p.reply);
    const replyId = (p: PlannedWindow) => seedId(`reply:${p.student}:${p.week}`);
    await insertRows(
      tx,
      "replies",
      [
        ["id", "uuid"],
        ["window_id", "uuid"],
        ["guardian_id", "uuid"],
        ["audio_path", "text"],
        ["audio_seconds", "numeric"],
        ["transcript", "text"],
        ["text", "text"],
        ["created_at", "timestamptz"],
        ["acknowledged_by", "uuid"],
        ["acknowledged_at", "timestamptz"],
      ],
      replied.map((p) => ({
        id: replyId(p),
        window_id: id(p),
        guardian_id: SEED.guardians[p.reply!.from],
        audio_path: p.reply!.audioPath ?? null,
        audio_seconds: p.reply!.seconds ?? null,
        transcript: p.reply!.transcript ?? null,
        text: p.reply!.text,
        created_at: p.reply!.at,
        acknowledged_by: p.reply!.ackBy ? staff(p.reply!.ackBy) : null,
        acknowledged_at: p.reply!.ackAt,
      })),
    );
    await insertRows(
      tx,
      "reply_reminders",
      [
        ["reply_id", "uuid"],
        ["staff_id", "uuid"],
        ["channel", "public.channel"],
        ["sent_at", "timestamptz"],
      ],
      replied
        .filter((p) => p.reply!.reminderAt)
        .map((p) => ({
          reply_id: replyId(p),
          staff_id: staff(info(p).section.tutor),
          channel: "whatsapp",
          sent_at: p.reply!.reminderAt,
        })),
    );
    await insertRows(
      tx,
      "psychology_referrals",
      [
        ["window_id", "uuid"],
        ["student_id", "uuid"],
        ["referred_by", "uuid"],
        ["reason", "text"],
        ["created_at", "timestamptz"],
        ["acknowledged_by", "uuid"],
        ["acknowledged_at", "timestamptz"],
      ],
      plans
        .filter((p) => p.referral)
        .map((p) => ({
          window_id: id(p),
          student_id: info(p).id,
          referred_by: staff(p.referral!.by),
          reason: "Protocolo de semana difícil: informar a Psicología.",
          created_at: p.referral!.at,
          acknowledged_by: p.referral!.ackBy ? staff(p.referral!.ackBy) : null,
          acknowledged_at: p.referral!.ackAt,
        })),
    );
  }

  // E9 and E12 (student and insights areas): the coordinator looks after Global Primary and
  // Global Secondary; Mateo's submission is linked to the window built from it.
  private async studentAndInsights() {
    await insertRows(
      this.tx,
      "coordinator_stages",
      [
        ["staff_id", "uuid"],
        ["stage", "public.stage"],
        ["granted_by", "uuid"],
      ],
      ["global_primary", "global_secondary"].map((stage) => ({
        staff_id: SEED.staff.rosa,
        stage,
        granted_by: SEED.staff.karen,
      })),
    );
    await this.q(
      "update public.student_submissions set window_id = $3, observed_on = $4, sent_at = $5 where student_id = $1 and week_id = $2",
      [
        SEED.students.mateo,
        SEED.week(CURRENT_WEEK),
        SEED.window("mateo", CURRENT_WEEK),
        addDays(weekStart(CURRENT_WEEK), 3),
        at(addDays(weekStart(CURRENT_WEEK), 3), 9, 20),
      ],
    );
  }

  // ── Paradise Ascend (migration 0010): every Global Secondary student's path ─────────
  // Tutor kinds are recorded in the name of the section's tutor; decisions and questions
  // are the student's own. One statement for every row (batch.ts); the guard still runs.
  private async ascend() {
    const rows = planAscend(SECTIONS);
    const byStudent = new Map<string, number>();
    await insertRows(
      this.tx,
      "ascend_records",
      [
        ["id", "uuid"],
        ["student_id", "uuid"],
        ["step_key", "text"],
        ["kind", "public.ascend_kind"],
        ["route", "public.ascend_route"],
        ["note", "text"],
        ["occurred_on", "date"],
        ["staff_id", "uuid"],
        ["by_student", "boolean"],
        ["created_at", "timestamptz"],
      ],
      rows.map((row) => {
        const n = byStudent.get(row.student) ?? 0;
        byStudent.set(row.student, n + 1);
        const student = this.students.get(row.student)!;
        const own = row.kind === "decision" || row.kind === "pregunta";
        return {
          id: seedId(`ascend:${row.student}:${n}`),
          student_id: student.id,
          step_key: row.step,
          kind: row.kind,
          route: row.route ?? null,
          note: row.note,
          occurred_on: row.on,
          staff_id: own ? null : SEED.staff[student.section.tutor],
          by_student: own,
          created_at: at(row.on, 12),
        };
      }),
    );
  }

  // ── Family window (migration 0600): a withdrawn window, thread patterns ─────────────
  private async familyWindow() {
    await this.q(
      "update public.windows set status = 'descartado', withdrawn_reason = $2 where id = $1",
      [SEED.window(WITHDRAWN.student, WITHDRAWN.week), WITHDRAWN.reason],
    );
    for (const p of THREAD_PATTERNS) {
      const tutor = p.approvedBy ? SEED.staff[p.approvedBy] : null;
      await this.q(
        `insert into public.thread_patterns (id, student_id, school_year, statement, detail, window_ids, proposed_by, status, reviewed_by, reviewed_at)
         values ($1, $2, $3, $4, $5, $6::uuid[], 'system', $7, $8, $9)`,
        [
          seedId(`pattern:${p.student}`),
          SEED.students[p.student],
          SCHOOL_YEAR,
          p.statement,
          p.detail,
          p.weeks.map((w) => SEED.window(p.student, w)),
          tutor ? "aprobado" : "propuesto",
          tutor,
          tutor ? at("2027-05-24", 8, 30) : null,
        ],
      );
    }
  }
}
