import { runAsSystem, type Driver, type Tx } from "@/lib/db";
import type { Stage, StageVariant } from "@/lib/domain/enums";
import { addDays, limaInstant } from "@/lib/format";
import type { MediaStore } from "@/lib/ports/media";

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
  YEAR_STARTS_ON,
  type GuardianSeed,
  type SectionSeed,
  type WindowCopy,
} from "./data";
import { seedId } from "./ids";
import { SEED_MEDIA, writeSeedMedia } from "./media";

export { DEMO_NOW, CURRENT_WEEK } from "./data";
export { seedId } from "./ids";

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
 * itself exercises the database invariants.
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

// ── Helpers ──────────────────────────────────────────────────────────────────────────

function allGuardians(): GuardianSeed[] {
  const named = new Set(FAMILIES.flatMap((f) => f.children.map((c) => c.student)));
  const generated: GuardianSeed[] = [];
  let i = 0;
  for (const section of SECTIONS) {
    for (const st of section.students) {
      if (named.has(st.key)) continue;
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
    }
  }
  return [...FAMILIES, ...generated];
}

const weekStart = (n: number) => addDays(YEAR_STARTS_ON, 7 * (n - 1));
const weekFriday = (n: number) => addDays(weekStart(n), 4);
const sendAt = (n: number) => limaInstant(weekFriday(n), 16, 0);
const at = (day: string, hour: number, minute = 0) => limaInstant(day, hour, minute);

interface StudentInfo {
  key: string;
  id: string;
  first: string;
  section: SectionSeed;
  index: number;
}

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
          section,
          index,
        }),
      );
    }
  }

  async run(): Promise<void> {
    await this.staff();
    await this.sectionsAndStudents();
    await this.calendar();
    await this.familiesAndConsents();
    await this.curriculum();
    await this.history();
    await this.currentWeek();
    await this.studentAndInsights();
    await this.familyWindow();
  }

  private q(sql: string, params: unknown[] = []) {
    return this.tx.query(sql, params);
  }

  private async staff() {
    for (const s of STAFF) {
      const id = SEED.staff[s.key]!;
      await this.q("insert into public.staff (id, display_name, role) values ($1, $2, $3)", [
        id,
        s.displayName,
        s.role,
      ]);
      await this.q(
        "insert into public.staff_private (staff_id, full_name, email) values ($1, $2, $3)",
        [id, s.fullName, s.email],
      );
    }
  }

  private async sectionsAndStudents() {
    for (const section of SECTIONS) {
      const sid = SEED.sections[section.key]!;
      await this.q(
        `insert into public.sections (id, school_year, stage, name, grade_label, tutor_staff_id)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          sid,
          SCHOOL_YEAR,
          section.stage,
          section.name,
          section.gradeLabel,
          SEED.staff[section.tutor],
        ],
      );
      for (const t of section.teachers) {
        await this.q(
          "insert into public.staff_sections (staff_id, section_id, area) values ($1, $2, $3)",
          [SEED.staff[t.staff], sid, t.area],
        );
      }
      for (const st of section.students) {
        await this.q(
          `insert into public.students (id, first_name, last_name, birth_date, section_id) values ($1, $2, $3, $4, $5)`,
          [SEED.students[st.key], st.first, st.last, st.born, sid],
        );
      }
    }
    for (const a of STUDENT_ACCOUNTS) {
      await this.q("insert into public.student_accounts (student_id, email) values ($1, $2)", [
        SEED.students[a.student],
        a.email,
      ]);
    }
  }

  private async calendar() {
    for (let n = 1; n <= WEEK_COUNT; n += 1) {
      const holiday = n === HOLIDAY_WEEK.number;
      await this.q(
        `insert into public.weeks (id, school_year, number, starts_on, ends_on, capture_closes_at, send_at, is_holiday, holiday_label)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          SEED.week(n),
          SCHOOL_YEAR,
          n,
          weekStart(n),
          weekFriday(n),
          at(weekFriday(n), 15),
          sendAt(n),
          holiday,
          holiday ? HOLIDAY_WEEK.label : null,
        ],
      );
    }
    for (const r of RUTA_PRACTICES) {
      await this.q(
        "insert into public.ruta_practices (id, school_year, month, title, practice) values ($1, $2, $3, $4, $5)",
        [seedId(`ruta:${r.month}`), SCHOOL_YEAR, r.month, r.title, r.practice],
      );
    }
  }

  private async familiesAndConsents() {
    const kinds = ["datos", "imagen", "voz", "whatsapp"] as const;
    for (const kind of kinds) {
      await this.q(
        `insert into public.consent_documents (kind, version, title, body, effective_from) values ($1, '1.0', $2, $3, '2027-02-01')`,
        [
          kind,
          `Borrador de prueba · consentimiento de ${kind}`,
          "Texto de prueba con datos ficticios. El texto real lo redacta y aprueba la asesoría legal (L-02) antes de usar datos reales.",
        ],
      );
    }
    for (const g of this.guardians) {
      const gid = SEED.guardians[g.key]!;
      await this.q(
        "insert into public.guardians (id, full_name, preferred_name) values ($1, $2, $3)",
        [gid, g.fullName, g.preferredName],
      );
      await this.q(
        "insert into public.guardian_contacts (guardian_id, phone_e164, email, whatsapp_opt_in_at) values ($1, $2, $3, $4)",
        [gid, g.phone, g.email, g.whatsapp ? at("2027-02-15", 9) : null],
      );
      for (const c of g.children) {
        const verified = c.verified ? at("2027-02-20", 10) : null;
        await this.q(
          `insert into public.guardian_students (guardian_id, student_id, relationship, household, verified_by_staff_id, verified_at)
           values ($1, $2, $3, $4, $5, $6)`,
          [
            gid,
            SEED.students[c.student],
            c.relationship,
            c.household,
            c.verified ? SEED.staff.karen : null,
            verified,
          ],
        );
        if (!c.verified) continue;
        for (const kind of kinds) {
          if (g.withhold?.includes(kind)) continue;
          if (kind === "whatsapp" && !g.whatsapp) continue;
          await this.q(
            "insert into public.consents (guardian_id, student_id, kind, version, granted_at) values ($1, $2, $3, '1.0', $4)",
            [gid, SEED.students[c.student], kind, at("2027-02-15", 9)],
          );
        }
      }
    }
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

  private async curriculum() {
    for (const section of SECTIONS) {
      const units: { id: string; area: string }[] = [];
      for (const u of SYLLABUS[section.key] ?? []) {
        const id = seedId(`syllabus:${section.key}:${u.area}:${u.unit}`);
        await this.q(
          `insert into public.syllabus_units (id, section_id, area, bimester, unit, title, outcomes)
           values ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
          [
            id,
            SEED.sections[section.key],
            u.area,
            u.bimester,
            u.unit,
            u.title,
            JSON.stringify(
              u.outcomes.map((text, i) => ({
                code: `${section.key.toUpperCase()}-${u.unit}-${i + 1}`,
                text,
              })),
            ),
          ],
        );
        units.push({ id, area: u.area });
      }
      this.syllabusBySection.set(section.key, units);
    }
    for (const [i, g] of MAPA_GOALS.entries()) {
      const id = seedId(`goal:${g.student}:${i}`);
      await this.q(
        `insert into public.mapa_goals (id, student_id, question, text, progress, bimester, shared_with_family)
         values ($1, $2, $3, $4, $5, 2, $6)`,
        [id, SEED.students[g.student], g.question, g.text, g.progress, g.shared],
      );
      this.goals.set(g.student, [
        ...(this.goals.get(g.student) ?? []),
        { id, question: g.question },
      ]);
    }
  }

  // ── Windows ────────────────────────────────────────────────────────────────────────

  private sourceRef(
    student: StudentInfo,
    kind: string,
    text: string,
    label: string,
  ): string | null {
    if (kind === "aprendizaje" || kind === "ascend") {
      const units = this.syllabusBySection.get(student.section.key) ?? [];
      const unit = units.find((u) => text.startsWith(u.area.split(" · ")[0]!)) ?? units[0];
      return unit ? `syllabus:${unit.id}` : null;
    }
    if (kind === "mapa") {
      const q = /Ser|Oficio|Carácter|Contribución/.exec(label)?.[0];
      const map: Record<string, string> = {
        Ser: "ser",
        Oficio: "oficio",
        Carácter: "caracter",
        Contribución: "contribucion",
      };
      const goal =
        (this.goals.get(student.key) ?? []).find((g) => g.question === map[q ?? ""]) ??
        this.goals.get(student.key)?.[0];
      return goal ? `mapa:${goal.id}` : null;
    }
    return null;
  }

  private variantFor(stage: Stage, hard?: boolean): StageVariant {
    return hard ? "dificil" : stage;
  }

  private async insertWindow(
    student: StudentInfo,
    week: number,
    w: Partial<WindowCopy> & {
      status: string;
      draftedBy?: "pipeline" | "staff" | "student" | null;
      captureId?: string | null;
    },
  ): Promise<string> {
    const id = SEED.window(student.key, week);
    const tutor = SEED.staff[student.section.tutor]!;
    const observed = w.observedDow ? addDays(weekStart(week), w.observedDow - 1) : null;
    const variant = this.variantFor(student.section.stage, w.hard);
    const photoPath = w.photo === "valentina-graph" ? SEED_MEDIA.valentinaGraph : null;
    const drawingPath = w.drawing === "thiago-plant" ? SEED_MEDIA.thiagoPlant : null;
    const audioPath = w.childAudioSeconds ? SEED_MEDIA.thiagoVoice : null;
    const month = Number(weekFriday(week).slice(5, 7));
    await this.q(
      `insert into public.windows
        (id, student_id, week_id, stage_variant, status, drafted_by, capture_id, moment, context_line, child_words,
         child_agreed_to_share, child_audio_path, child_audio_seconds, photo_path, photo_alt, drawing_path, drawing_alt,
         question, question_guidance, tutor_line, ruta_practice_id, pdp_question, author_staff_id, observed_on)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)`,
      [
        id,
        student.id,
        SEED.week(week),
        variant,
        w.status,
        w.draftedBy ?? null,
        w.captureId ?? null,
        w.moment ?? null,
        w.contextLine ?? null,
        w.childWords ?? null,
        w.childAgreed ?? false,
        audioPath,
        w.childAudioSeconds ?? null,
        photoPath,
        photoPath
          ? "Gráfico de barras dibujado a mano con la medida de cuatro plumas de pavo real."
          : null,
        drawingPath,
        drawingPath ? "Dibujo de una planta en una maceta, con gotas de agua al lado." : null,
        w.question ?? null,
        w.guidance ?? null,
        w.tutorLine ?? null,
        w.moment && !w.hard ? seedId(`ruta:${month}`) : null,
        w.pdp ?? null,
        w.moment ? tutor : null,
        observed,
      ],
    );
    for (const [i, b] of (w.behind ?? []).entries()) {
      await this.q(
        "insert into public.window_behind (window_id, position, kind, label, text, source_ref) values ($1, $2, $3, $4, $5, $6)",
        [id, i + 1, b.kind, b.label, b.text, this.sourceRef(student, b.kind, b.text, b.label)],
      );
    }
    return id;
  }

  private async approve(
    windowId: string,
    approver: string,
    when: Date,
    as: "tutor" | "delegate" = "tutor",
  ) {
    const { hash } = await this.tx.one<{ hash: string }>(
      "select app.window_content_hash(w) as hash from public.windows w where w.id = $1",
      [windowId],
    );
    await this.q(
      "insert into public.approvals (window_id, content_hash, approved_by, approved_as, approved_at) values ($1, $2, $3, $4, $5)",
      [windowId, hash, approver, as, when],
    );
    await this.q("update public.windows set status = 'aprobado' where id = $1", [windowId]);
  }

  private async deliver(student: StudentInfo, windowId: string, week: number) {
    const when = sendAt(week);
    await this.q(
      "update public.windows set status = 'programado', scheduled_for = $2 where id = $1",
      [windowId, when],
    );
    for (const g of this.guardians) {
      const link = g.children.find((c) => c.student === student.key && c.verified);
      if (!link) continue;
      const channel = g.whatsapp && !g.withhold?.includes("whatsapp") ? "whatsapp" : "email";
      await this.q(
        `insert into public.deliveries (window_id, guardian_id, channel, status, provider_id, attempted_at)
         values ($1, $2, $3, 'entregado', $4, $5)`,
        [windowId, SEED.guardians[g.key], channel, `seed:${windowId.slice(0, 8)}:${g.key}`, when],
      );
    }
    await this.q(
      "update public.windows set status = 'entregado', delivered_at = $2 where id = $1",
      [windowId, when],
    );
  }

  private async deliveredWindow(
    student: StudentInfo,
    copy: WindowCopy,
    draftedBy: "pipeline" | "staff" | "student",
  ) {
    const id = await this.insertWindow(student, copy.week, {
      ...copy,
      status: copy.hard ? "dificil" : "listo",
      draftedBy: copy.hard ? "staff" : draftedBy,
    });
    const friday = weekFriday(copy.week);
    await this.approve(id, SEED.staff[student.section.tutor]!, at(friday, 14, 40));
    await this.deliver(student, id, copy.week);
    if (copy.opened) {
      await this.q("update public.windows set status = 'abierto', opened_at = $2 where id = $1", [
        id,
        new Date(sendAt(copy.week).getTime() + 3 * 3_600_000),
      ]);
    }
    if (copy.reply) {
      const r = copy.reply;
      const created = new Date(sendAt(copy.week).getTime() + 5 * 3_600_000);
      await this.q(
        `insert into public.replies (window_id, guardian_id, audio_path, audio_seconds, transcript, text, created_at, acknowledged_by, acknowledged_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          id,
          SEED.guardians[r.from],
          r.transcript ? `seed/respuestas/${copy.week}-${r.from}.wav` : null,
          r.seconds ?? null,
          r.transcript ?? null,
          r.text ?? null,
          created,
          r.acknowledged ? SEED.staff[student.section.tutor] : null,
          r.acknowledged ? at(addDays(friday, 3), 8, 15) : null,
        ],
      );
    }
    if (copy.hard) {
      await this.q(
        "insert into public.psychology_referrals (window_id, student_id, referred_by, reason, created_at, acknowledged_by, acknowledged_at) values ($1, $2, $3, $4, $5, $6, $7)",
        [
          id,
          student.id,
          SEED.staff[student.section.tutor],
          "Protocolo de semana difícil: informar a Psicología.",
          at(friday, 12),
          SEED.staff.mariela,
          at(addDays(friday, 3), 9),
        ],
      );
    }
    return id;
  }

  private async history() {
    const s = (k: string) => this.students.get(k)!;
    for (const copy of VALENTINA) await this.deliveredWindow(s("valentina"), copy, "pipeline");
    for (const copy of MATEO) await this.deliveredWindow(s("mateo"), copy, "student");
    for (const copy of THIAGO) await this.deliveredWindow(s("thiago"), copy, "pipeline");

    // Everyone else: windows in weeks 11 and 12. Samuel has none (equity nudge, V07).
    for (const student of this.students.values()) {
      if (["valentina", "mateo", "thiago", "samuel"].includes(student.key)) continue;
      const pool = POOL[student.section.stage];
      for (const week of [11, 12]) {
        if (week === 11 && student.index % 5 === 4) continue; // a few single gaps
        const p = pool[(student.index + week) % pool.length]!;
        await this.deliveredWindow(
          student,
          {
            week,
            observedDow: (((student.index + week) % 4) + 1) as 1 | 2 | 3 | 4,
            pdp: p.pdp,
            moment: p.moment,
            question: p.question,
            behind: [
              {
                kind: "aprendizaje",
                label:
                  student.section.stage === "early_years"
                    ? "Lo que ya sabe hacer solo"
                    : "Lo que aprendió",
                text: p.learn,
              },
            ],
            opened: student.index % 3 !== 0,
          },
          student.section.stage === "global_secondary" ? "student" : "pipeline",
        );
      }
    }
  }

  private async capture(
    student: StudentInfo,
    week: number,
    staffKey: string,
    transcript: string | null,
    withAudio: boolean,
  ) {
    const id = seedId(`capture:${student.key}:${week}`);
    const audio = withAudio ? `seed/capturas/${student.key}-sem${week}.wav` : null;
    await this.q(
      `insert into public.captures (id, student_id, staff_id, week_id, client_capture_id, audio_path, audio_seconds, transcript, transcribed_at, observed_on)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        student.id,
        SEED.staff[staffKey],
        SEED.week(week),
        `seed-${student.key}-${week}`,
        audio,
        withAudio ? 24 : null,
        transcript,
        transcript ? at(addDays(weekStart(week), 2), 11) : null,
        addDays(weekStart(week), 2),
      ],
    );
    return id;
  }

  private async draftRun(windowId: string, captureId: string, outcome: "listo" | "marcado") {
    await this.q(
      `insert into public.draft_runs (window_id, capture_id, prompt_version, model, input_tokens, output_tokens, cost_usd_micros, latency_ms, transcribe_ms, outcome)
       values ($1, $2, 'fixture-1', 'fixture', 0, 0, 0, 40, 25, $3)`,
      [windowId, captureId, outcome],
    );
  }

  private async currentWeek() {
    const week = CURRENT_WEEK;
    const s = (k: string) => this.students.get(k)!;

    // 4.º B: every state of the Friday review (V08).
    for (const [key, c] of Object.entries(CURRENT_4B)) {
      const student = s(key);
      if (c.status === "ausente") {
        await this.q(
          "insert into public.week_markers (week_id, kind, student_id, note, created_by) values ($1, 'ausente', $2, $3, $4)",
          [SEED.week(week), student.id, "Ausente toda la semana.", SEED.staff.lucia],
        );
        await this.insertWindow(student, week, { status: "sin_momento" });
        continue;
      }
      if (c.status === "sin_momento") {
        await this.insertWindow(student, week, { status: "sin_momento" });
        continue;
      }
      if (c.status === "dificil") {
        const id = await this.insertWindow(student, week, {
          status: "dificil",
          hard: true,
          draftedBy: "staff",
        });
        await this.q(
          "insert into public.psychology_referrals (window_id, student_id, referred_by, reason, created_at) values ($1, $2, $3, $4, $5)",
          [
            id,
            student.id,
            SEED.staff.lucia,
            "Protocolo de semana difícil: informar a Psicología.",
            at("2027-05-26", 13),
          ],
        );
        continue;
      }
      const capturer = key === "ariana" ? "andres" : "lucia";
      const transcript = c.transcript ?? c.moment ?? null;
      if (c.status === "capturado") {
        const cap = await this.capture(student, week, capturer, null, true);
        await this.insertWindow(student, week, { status: "capturado", captureId: cap });
        continue;
      }
      if (c.status === "transcrito") {
        const cap = await this.capture(student, week, capturer, transcript, true);
        await this.insertWindow(student, week, { status: "transcrito", captureId: cap });
        continue;
      }
      const cap = await this.capture(student, week, capturer, transcript, false);
      const initial = c.status === "aprobado" ? "listo" : c.status;
      const id = await this.insertWindow(student, week, {
        status: initial,
        draftedBy: "pipeline",
        captureId: cap,
        observedDow: 3,
        pdp: "oficio",
        moment: c.moment,
        question: c.question,
        behind: c.learn ? [{ kind: "aprendizaje", label: "Lo que aprendió", text: c.learn }] : [],
      });
      if (initial !== "borrador")
        await this.draftRun(id, cap, initial === "marcado" ? "marcado" : "listo");
      if (c.flag) {
        await this.q(
          'insert into public.window_flags (window_id, "check", message, suggestion) values ($1, $2, $3, $4)',
          [id, c.flag.check, c.flag.message, c.flag.suggestion],
        );
      }
      if (c.status === "aprobado") await this.approve(id, SEED.staff.lucia!, at("2027-05-27", 9));
    }

    // 3.º A: Mateo wrote his own moment; the coordinator is delegated to approve this week.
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
    const mateo = s("mateo");
    await this.q(
      "insert into public.student_submissions (student_id, week_id, moment, question, share_with_family, status) values ($1, $2, $3, $4, true, 'enviado')",
      [mateo.id, SEED.week(week), MATEO_SUBMISSION.moment, MATEO_SUBMISSION.question],
    );
    await this.insertWindow(mateo, week, {
      status: "borrador",
      draftedBy: "student",
      observedDow: 4,
      pdp: "oficio",
      moment: MATEO_SUBMISSION.moment,
      question: MATEO_SUBMISSION.question,
      behind: [
        {
          kind: "ascend",
          label: "Paradise Ascend · 3.º, Explora",
          text: "Preparar un primer CV con lo que sabe hacer.",
        },
      ],
    });

    // Everyone else in 3.º A and the Sala de 4 años: some ready, some without a moment yet.
    for (const student of this.students.values()) {
      if (student.section.key === "4b" || student.key === "mateo") continue;
      if (student.key === "thiago") {
        const cap = await this.capture(student, week, "carla", null, true);
        await this.insertWindow(student, week, { status: "capturado", captureId: cap });
        continue;
      }
      if (student.index % 3 === 0) {
        await this.insertWindow(student, week, { status: "sin_momento" });
        continue;
      }
      const p =
        POOL[student.section.stage][(student.index + week) % POOL[student.section.stage].length]!;
      const cap = await this.capture(student, week, student.section.tutor, p.moment, false);
      const id = await this.insertWindow(student, week, {
        status: "listo",
        draftedBy: student.section.stage === "global_secondary" ? "student" : "pipeline",
        captureId: cap,
        observedDow: 2,
        pdp: p.pdp,
        moment: p.moment,
        question: p.question,
        behind: [
          {
            kind: "aprendizaje",
            label:
              student.section.stage === "early_years"
                ? "Lo que ya sabe hacer solo"
                : "Lo que aprendió",
            text: p.learn,
          },
        ],
      });
      if (student.section.stage !== "global_secondary") await this.draftRun(id, cap, "listo");
    }
  }

  // E9 and E12 (student and insights areas): the coordinator looks after Global Primary and
  // Global Secondary; Mateo's submission is linked to the window built from it.
  private async studentAndInsights() {
    for (const stage of ["global_primary", "global_secondary"]) {
      await this.q(
        "insert into public.coordinator_stages (staff_id, stage, granted_by) values ($1, $2, $3)",
        [SEED.staff.rosa, stage, SEED.staff.karen],
      );
    }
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

  // ── Family window (migration 0600): addressing, a withdrawn window, thread patterns ──
  private async familyWindow() {
    for (const section of SECTIONS) {
      await this.q("update public.sections set tutor_title = $2 where id = $1", [
        SEED.sections[section.key],
        section.tutorRoleLine.replace(/^su /, ""),
      ]);
    }
    for (const [key, pronoun] of Object.entries(STUDENT_PRONOUNS)) {
      await this.q("update public.students set family_pronoun = $2 where id = $1", [
        SEED.students[key],
        pronoun,
      ]);
    }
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
