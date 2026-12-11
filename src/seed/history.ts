/**
 * The generated part of the seed (revision 2): a school year so far for every student whose
 * story is not hand-written, and this week's state for the six newer sections. Pure and
 * deterministic: the same input always gives the same plan (seeded PRNG, no clock).
 *
 * What it aims for, so the leadership figures read as a real term:
 *   - most weeks delivered, with honest gaps (no moment that week) and a few absences;
 *   - the four PDP questions unevenly spread per student;
 *   - about one «semana difícil» per nine students, always routed to Psicología;
 *   - families who open on Friday, at the weekend, later in the week or rarely;
 *   - replies from a minority of families, most acknowledged by the tutor;
 *   - every student with a delivered window in week 11 or 12, so the only equity case in the
 *     demo is still Samuel (the hand-written example with no windows).
 */
import { PDP_LABEL, type BehindKind, type PdpQuestion } from "@/lib/domain/enums";
import { addDays } from "@/lib/format";

import {
  ABSENCE_NOTES,
  GOAL_STEPS,
  GOALS,
  HARD_REPLIES,
  HARD_WEEKS,
  MOMENTS,
  REPLIES,
  type MomentSeed,
} from "./bank";
import { at, isoDow, plusMinutes, sendAt, weekFriday, weekStart } from "./calendar";
import {
  CURRENT_WEEK,
  DEMO_NOW,
  HOLIDAY_WEEK,
  MAPA_GOALS,
  SYLLABUS,
  type SectionSeed,
} from "./data";
import { seedId } from "./ids";
import { rng, type Rng } from "./random";
import { ASCEND_LABEL, SECTION_NO_CLASSES, SECTION_UNITS } from "./school";

// ── Plan types (shared with the hand-written windows in index.ts) ────────────────────

export interface PlannedBehind {
  kind: BehindKind;
  label: string;
  text: string;
  ref: string | null;
}

export interface PlannedCapture {
  staff: string;
  /** null: the database default (now()), as the week in progress always had. */
  createdAt: Date | null;
  audio: boolean;
  seconds: number | null;
  transcript: string | null;
  transcribedAt: Date | null;
  observedOn: string;
}

export interface PlannedReply {
  from: string;
  text: string | null;
  transcript?: string | null;
  seconds?: number | null;
  audioPath?: string | null;
  at: Date;
  ackBy: string | null;
  ackAt: Date | null;
  /** The 24 h reminder the job sent for a reply nobody acknowledged. */
  reminderAt: Date | null;
}

export interface PlannedWindow {
  student: string;
  week: number;
  hard: boolean;
  status: "sin_momento" | "capturado" | "transcrito" | "borrador" | "marcado" | "listo" | "dificil";
  draftedBy: "pipeline" | "staff" | "student" | null;
  observedOn: string | null;
  pdp: PdpQuestion | null;
  moment: string | null;
  contextLine?: string | null;
  childWords?: string | null;
  childAgreed?: boolean;
  childAudio?: { path: string; seconds: number } | null;
  photo?: { path: string; alt: string } | null;
  drawing?: { path: string; alt: string } | null;
  question: string | null;
  guidance?: string | null;
  tutorLine?: string | null;
  behind: PlannedBehind[];
  capture?: PlannedCapture | null;
  /** Draft runs; createdAt null means the database default. */
  runs?: { outcome: "listo" | "marcado"; createdAt: Date | null }[];
  flag?: {
    check: "hecho_concreto" | "otro_estudiante" | "pregunta_abierta";
    message: string;
    suggestion: string;
    createdAt: Date | null;
    resolvedAt: Date | null;
    resolvedBy: string | null;
  } | null;
  approval?: { by: string; at: Date; as: "tutor" | "delegate"; bulk: boolean } | null;
  deliverAt?: Date | null;
  openedAt?: Date | null;
  reply?: PlannedReply | null;
  referral?: { by: string; at: Date; ackBy: string | null; ackAt: Date | null } | null;
}

export interface PlannedGoal {
  id: string;
  student: string;
  question: PdpQuestion;
  text: string;
  progress: "en_inicio" | "en_desarrollo" | "consolidado";
  shared: boolean;
}

export interface PlannedMarker {
  week: number;
  kind: "ausente" | "sin_clases_seccion";
  student?: string;
  section?: string;
  note: string;
  by: string;
  createdAt: Date | null;
}

export interface HistoryStudent {
  key: string;
  first: string;
  pronoun: "el" | "ella";
  section: SectionSeed;
  /** Verified guardians who receive this student's windows. */
  guardians: string[];
}

export interface HistoryInput {
  /** Every student, in section order. */
  students: HistoryStudent[];
  /** Students whose year is hand-written or deliberately empty (Samuel). */
  skip: ReadonlySet<string>;
  /** This week's moment text per student, never repeated in their history. */
  currentMoments: ReadonlyMap<string, string>;
  /** `student:week` pairs that must stay without a family reply (tests and stories rely on it). */
  noReply: ReadonlySet<string>;
  /** `student:week` pairs that must be delivered (a test or a later story builds on them). */
  force: ReadonlySet<string>;
  /** Students who get no generated hard week (they already have one this year). */
  noHard: ReadonlySet<string>;
  /** Sections whose week in progress is generated here (the first three are hand-written). */
  currentWeekSections: ReadonlySet<string>;
}

export interface HistoryPlan {
  windows: PlannedWindow[];
  goals: PlannedGoal[];
  markers: PlannedMarker[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────────────

const HISTORY_WEEKS = Array.from({ length: CURRENT_WEEK - 1 }, (_, i) => i + 1).filter(
  (w) => w !== HOLIDAY_WEEK.number,
);
const NOW = new Date(DEMO_NOW).getTime();

/** Resolve `[a|b]` choices and the student's pronoun forms. */
export function voice(text: string, pronoun: "el" | "ella", r?: Rng): string {
  const ella = pronoun === "ella";
  return text
    .replace(/\[([^\]]+)\]/g, (_, options: string) => {
      const list = options.split("|");
      return r ? r.pick(list) : list[0]!;
    })
    .replace(/\{Lo\}/g, ella ? "La" : "Lo")
    .replace(/\{lo\}/g, ella ? "la" : "lo")
    .replace(/\{el\}/g, ella ? "ella" : "él")
    .replace(/\{o\}/g, ella ? "a" : "o");
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function unitRef(section: string, area: string): string | null {
  const u = (SYLLABUS[section] ?? []).find((x) => x.area === area);
  return u ? `syllabus:${seedId(`syllabus:${section}:${u.area}:${u.unit}`)}` : null;
}

/** The next weekday (Mon–Fri) after `day`, at a morning hour: when a tutor reads replies. */
function nextSchoolMorning(day: string, r: Rng): Date {
  let d = addDays(day, 1);
  while (isoDow(d) > 5) d = addDays(d, 1);
  return plusMinutes(at(d, 7, 0), r.int(35, 140));
}

const limaDay = (d: Date) => new Date(d.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);

type OpenStyle = "viernes" | "fin_de_semana" | "semana" | "a_veces";

function openedAt(deliverAt: Date, week: number, style: OpenStyle, r: Rng): Date | null {
  const friday = weekFriday(week);
  const saturday = addDays(friday, 1);
  const monday = addDays(friday, 3);
  const pick = (s: OpenStyle): Date => {
    if (s === "viernes") return plusMinutes(deliverAt, r.int(4, 330));
    if (s === "fin_de_semana")
      return at(r.chance(0.6) ? saturday : addDays(saturday, 1), r.int(8, 20), r.int(0, 59));
    return at(addDays(monday, r.int(0, 2)), r.int(6, 21), r.int(0, 59));
  };
  let opened: Date | null;
  if (style === "viernes") opened = r.chance(0.95) ? pick("viernes") : pick("semana");
  else if (style === "fin_de_semana") opened = r.chance(0.92) ? pick("fin_de_semana") : null;
  else if (style === "semana") opened = r.chance(0.85) ? pick("semana") : null;
  else
    opened = r.chance(0.4) ? pick(r.pick(["viernes", "fin_de_semana", "semana"] as const)) : null;
  if (opened && opened.getTime() > NOW - 30 * 60_000) return null;
  return opened;
}

const FLAGS = [
  {
    check: "hecho_concreto" as const,
    message: "Adjetivo sin hecho: «muy bien».",
    suggestion: "¿Qué hizo exactamente, qué día y con qué? Treinta segundos más bastan.",
  },
  {
    check: "pregunta_abierta" as const,
    message: "La pregunta se responde con sí o no.",
    suggestion: "Una pregunta abierta invita a contar: «¿qué…?», «¿cómo…?».",
  },
  {
    check: "hecho_concreto" as const,
    message: "Falta el hecho: dice «participó», no qué hizo.",
    suggestion: "Diga qué hizo, cuándo y con qué.",
  },
];

// ── The plan ─────────────────────────────────────────────────────────────────────────

interface Profile {
  rate: number;
  pdp: Record<PdpQuestion, number>;
  open: OpenStyle;
  replyRate: number;
  hardWeek: number | null;
}

function profile(s: HistoryStudent, noHard: boolean, noClasses: Set<number>): Profile {
  const r = rng(`profile:${s.key}`);
  const rate = Number(r.weighted({ "0.97": 58, "0.9": 32, "0.78": 10 }));
  const pdp = {
    ser: 0.4 + r.next() * 2.2,
    oficio: 0.4 + r.next() * 2.2,
    caracter: 0.4 + r.next() * 2.2,
    contribucion: 0.4 + r.next() * 2.2,
  };
  const open = r.weighted<OpenStyle>({ viernes: 44, fin_de_semana: 26, semana: 16, a_veces: 14 });
  const replyRate = r.chance(0.3) ? 0.2 : 0.03;
  const hardCandidates = [5, 6, 7, 8, 9, 10, 11].filter((w) => !noClasses.has(w));
  const hardWeek = !noHard && r.chance(0.11) ? r.pick(hardCandidates) : null;
  return { rate, pdp, open, replyRate, hardWeek };
}

interface SectionContext {
  section: SectionSeed;
  grade: number;
  units: string[];
  entries: MomentSeed[];
}

function sectionContext(section: SectionSeed): SectionContext {
  const plan = SECTION_UNITS[section.key];
  if (!plan) throw new Error(`seed: no unit plan for section ${section.key}`);
  const units = Object.keys(plan.units);
  const entries = MOMENTS[section.stage].filter(
    (m) =>
      (m.unit === undefined || units.includes(m.unit)) &&
      (m.grades === undefined || m.grades.includes(plan.grade)),
  );
  return { section, grade: plan.grade, units, entries };
}

/** Goals: generated for students with none; existing shared goals are linked by their text. */
function goalsFor(
  s: HistoryStudent,
  existing: { id: string; question: PdpQuestion; text: string; shared: boolean }[],
): {
  planned: PlannedGoal[];
  byKey: Map<string, { id: string; question: PdpQuestion; text: string }>;
} {
  const bank = GOALS[s.section.stage];
  const byKey = new Map<string, { id: string; question: PdpQuestion; text: string }>();
  if (existing.length > 0) {
    for (const [key, g] of Object.entries(bank)) {
      const match = existing.find((e) => e.shared && e.text === g.text);
      if (match) byKey.set(key, match);
    }
    return { planned: [], byKey };
  }
  const r = rng(`goals:${s.key}`);
  const n = r.chance(0.6) ? 2 : 3;
  const picked: string[] = [];
  for (const key of r.shuffle(Object.keys(bank))) {
    if (picked.length >= n) break;
    if (picked.some((k) => bank[k]!.question === bank[key]!.question)) continue;
    picked.push(key);
  }
  const planned = picked.map((key) => {
    const g = bank[key]!;
    const goal: PlannedGoal = {
      id: seedId(`goal:${s.key}:${key}`),
      student: s.key,
      question: g.question,
      text: g.text,
      progress: r.weighted({ en_inicio: 30, en_desarrollo: 55, consolidado: 15 }),
      shared: r.chance(0.75),
    };
    if (goal.shared) byKey.set(key, goal);
    return goal;
  });
  return { planned, byKey };
}

interface Picked {
  entry: MomentSeed;
  r: Rng;
}

export function planHistory(input: HistoryInput): HistoryPlan {
  const windows: PlannedWindow[] = [];
  const markers: PlannedMarker[] = [];
  const goals: PlannedGoal[] = [];

  const existingGoals = new Map<
    string,
    { id: string; question: PdpQuestion; text: string; shared: boolean }[]
  >();
  for (const [i, g] of MAPA_GOALS.entries()) {
    existingGoals.set(g.student, [
      ...(existingGoals.get(g.student) ?? []),
      {
        id: seedId(`goal:${g.student}:${i}`),
        question: g.question,
        text: g.text,
        shared: g.shared,
      },
    ]);
  }

  const bySection = new Map<string, HistoryStudent[]>();
  for (const s of input.students) {
    bySection.set(s.section.key, [...(bySection.get(s.section.key) ?? []), s]);
  }

  for (const [sectionKey, roster] of bySection) {
    const ctx = sectionContext(roster[0]!.section);
    const tutor = ctx.section.tutor;
    const noClasses = new Set(
      SECTION_NO_CLASSES.filter((x) => x.section === sectionKey).map((x) => x.week),
    );
    for (const x of SECTION_NO_CLASSES.filter((y) => y.section === sectionKey)) {
      markers.push({
        week: x.week,
        kind: "sin_clases_seccion",
        section: sectionKey,
        note: x.note,
        by: tutor,
        createdAt: at(weekStart(x.week), 8, 10),
      });
    }

    const used = new Map<string, Set<string>>(); // student → entry ids
    const usedInWeek = new Map<number, Map<string, number>>(); // week → entry id → times
    const goalMaps = new Map<
      string,
      Map<string, { id: string; question: PdpQuestion; text: string }>
    >();
    const profiles = new Map<string, Profile>();
    const states = new Map<string, Map<number, "delivered" | "gap" | "absent" | "hard">>();

    for (const s of roster) {
      used.set(s.key, new Set());
      if (input.skip.has(s.key)) continue;
      const g = goalsFor(s, existingGoals.get(s.key) ?? []);
      goals.push(...g.planned);
      goalMaps.set(s.key, g.byKey);
      const p = profile(s, input.noHard.has(s.key), noClasses);
      profiles.set(s.key, p);
      const r = rng(`weeks:${s.key}`);
      const st = new Map<number, "delivered" | "gap" | "absent" | "hard">();
      for (const w of HISTORY_WEEKS) {
        if (noClasses.has(w)) continue;
        if (p.hardWeek === w) st.set(w, "hard");
        else if (r.chance(0.025)) st.set(w, "absent");
        else st.set(w, r.chance(p.rate * (w <= 2 ? 0.88 : 1)) ? "delivered" : "gap");
      }
      for (const w of HISTORY_WEEKS) if (input.force.has(`${s.key}:${w}`)) st.set(w, "delivered");
      // Nobody but Samuel is two counted weeks without a delivered window at week 12.
      const ok = (w: number) => st.get(w) === "delivered" || st.get(w) === "hard";
      if (!ok(11) && !ok(12)) st.set(st.get(12) === "absent" ? 11 : 12, "delivered");
      states.set(s.key, st);
    }

    const pickEntry = (s: HistoryStudent, week: number): Picked => {
      const r = rng(`moment:${s.key}:${week}`);
      const p = profiles.get(s.key);
      const mine = used.get(s.key)!;
      const current = input.currentMoments.get(s.key);
      const step = HISTORY_WEEKS.indexOf(week);
      const focus = new Set([
        ctx.units[Math.floor(Math.max(step, 0) / 2) % ctx.units.length],
        ctx.units[(Math.floor(Math.max(step, 0) / 2) + 1) % ctx.units.length],
      ]);
      const weekUse = usedInWeek.get(week) ?? new Map<string, number>();
      const candidates = ctx.entries.filter((e) => !mine.has(e.id) && e.moment !== current);
      const pool = candidates.length > 0 ? candidates : ctx.entries;
      const weights: Record<string, number> = {};
      for (const e of pool) {
        let wgt = e.unit ? (focus.has(e.unit) ? 3 : 0.8) : 1.2;
        wgt *= p ? p.pdp[e.pdp] : 1;
        wgt *= 0.15 ** (weekUse.get(e.id) ?? 0);
        weights[e.id] = wgt;
      }
      const id = r.weighted(weights);
      const entry = pool.find((e) => e.id === id)!;
      mine.add(entry.id);
      weekUse.set(entry.id, (weekUse.get(entry.id) ?? 0) + 1);
      usedInWeek.set(week, weekUse);
      return { entry, r };
    };

    const content = (s: HistoryStudent, picked: Picked) => {
      const { entry, r } = picked;
      const stage = ctx.section.stage;
      const behind: PlannedBehind[] = [];
      if (entry.unit) {
        const area = SECTION_UNITS[sectionKey]!.units[entry.unit]!;
        const ref = unitRef(sectionKey, area);
        if (entry.unit === "gs.ascend") {
          behind.push({ kind: "ascend", label: ASCEND_LABEL[ctx.grade]!, text: entry.learn!, ref });
        } else {
          behind.push({
            kind: "aprendizaje",
            label: stage === "early_years" ? "Lo que ya sabe hacer solo" : "Lo que aprendió",
            text: stage === "early_years" ? entry.learn! : `${area}: ${entry.learn!}`,
            ref,
          });
        }
      }
      const goal = entry.goal ? goalMaps.get(s.key)?.get(entry.goal) : undefined;
      if (goal && r.chance(0.7)) {
        behind.push({
          kind: "mapa",
          label: `${stage === "early_years" ? "Mi camino" : "Su Mapa Personal"} · ${PDP_LABEL[goal.question]}`,
          text: `Su meta es «${lowerFirst(goal.text)}». ${r.pick(GOAL_STEPS)}`,
          ref: `mapa:${goal.id}`,
        });
      }
      if (entry.valor && (behind.length === 0 || r.chance(0.6))) {
        behind.push({
          kind: "valor",
          label: `El valor que se vio · ${entry.valor[0]}`,
          text: voice(entry.valor[1], s.pronoun, r),
          ref: null,
        });
      }
      return {
        pdp: entry.pdp,
        moment: voice(entry.moment, s.pronoun, r),
        question: voice(entry.question, s.pronoun, r),
        childWords: entry.words ? voice(entry.words, s.pronoun, r) : null,
        childAgreed: Boolean(entry.words),
        tutorLine: entry.tutorLine ? voice(entry.tutorLine, s.pronoun, r) : null,
        behind: behind.slice(0, 3),
      };
    };

    // ── History, week by week, so each Friday review is one sitting per section ──────
    const tutorRng = rng(`tutor:${tutor}`);
    const story = ["lucia", "diego", "carla"].includes(tutor);
    const baseMinutes = story ? 14 * 60 : tutorRng.int(8, 12) * 60 + tutorRng.pick([0, 15, 30, 45]);

    for (const week of HISTORY_WEEKS) {
      if (noClasses.has(week)) continue;
      const friday = weekFriday(week);
      const review = rng(`review:${sectionKey}:${week}`);
      const late = week >= 2 && week <= 10 && !story && review.chance(0.05);
      let clock = late
        ? at(friday, 16, review.int(8, 25))
        : plusMinutes(at(friday, 0, 0), baseMinutes + review.int(0, 25));
      const pending: PlannedWindow[] = [];
      const individually: PlannedWindow[] = [];

      for (const s of roster) {
        if (input.skip.has(s.key)) continue;
        const state = states.get(s.key)!.get(week);
        const r = rng(`window:${s.key}:${week}`);
        if (state === "absent") {
          markers.push({
            week,
            kind: "ausente",
            student: s.key,
            note: r.pick(ABSENCE_NOTES),
            by: tutor,
            createdAt: at(friday, 9, r.int(0, 50)),
          });
          continue;
        }
        if (state !== "delivered" && state !== "hard") continue;
        const dow = r.int(1, 4);
        const observedOn = addDays(weekStart(week), dow - 1);

        if (state === "hard") {
          const h = r.pick(HARD_WEEKS[ctx.section.stage]);
          const w: PlannedWindow = {
            student: s.key,
            week,
            hard: true,
            status: "dificil",
            draftedBy: "staff",
            observedOn,
            pdp: "ser",
            moment: voice(h.moment, s.pronoun, r),
            contextLine: voice(h.contextLine, s.pronoun, r),
            question: voice(h.question, s.pronoun, r),
            guidance: voice(h.guidance, s.pronoun, r),
            behind: [
              { kind: "aula", label: "En el aula", text: voice(h.aula, s.pronoun, r), ref: null },
              {
                kind: "propuesta",
                label: "Mi propuesta",
                text: voice(h.propuesta, s.pronoun, r),
                ref: null,
              },
            ],
            referral: {
              by: tutor,
              at: at(addDays(weekStart(week), Math.min(dow, 4)), 13, r.int(0, 50)),
              ackBy: "mariela",
              ackAt: at(addDays(weekStart(week), Math.min(dow, 4)), 16, r.int(0, 50)),
            },
          };
          individually.unshift(w);
          pending.push(w);
          continue;
        }

        const c = content(s, pickEntry(s, week));
        const pipeline = ctx.section.stage !== "global_secondary";
        const w: PlannedWindow = {
          student: s.key,
          week,
          hard: false,
          status: "listo",
          draftedBy: pipeline ? "pipeline" : "student",
          observedOn,
          pdp: c.pdp,
          moment: c.moment,
          childWords: c.childWords,
          childAgreed: c.childAgreed,
          question: c.question,
          tutorLine: c.tutorLine,
          behind: c.behind,
        };
        if (pipeline) {
          const captured = at(observedOn, r.int(9, 14), r.int(0, 59));
          // The tutor's voice note is not kept in the demo (no file behind it); its length is.
          w.capture = {
            staff: tutor,
            createdAt: captured,
            audio: false,
            seconds: r.int(110, 296) / 10,
            transcript: c.moment,
            transcribedAt: plusMinutes(captured, 1),
            observedOn,
          };
          const flagged = r.chance(0.12);
          w.runs = [
            { outcome: flagged ? "marcado" : "listo", createdAt: plusMinutes(captured, 2) },
          ];
          if (flagged) {
            w.flag = {
              ...r.pick(FLAGS),
              createdAt: plusMinutes(captured, 2),
              resolvedAt: null,
              resolvedBy: tutor,
            };
            individually.push(w);
          }
        }
        if (!w.flag && r.chance(0.22)) individually.push(w);
        pending.push(w);
      }

      // The Friday review: one by one first (hard weeks, flags, a few read closely), then the
      // rest in one bulk approval.
      for (const w of individually) {
        clock = plusMinutes(clock, review.int(1, 4));
        if (w.flag) w.flag.resolvedAt = plusMinutes(clock, -1);
        w.approval = { by: tutor, at: clock, as: "tutor", bulk: false };
      }
      clock = plusMinutes(clock, review.int(2, 6));
      for (const w of pending) {
        w.approval ??= { by: tutor, at: clock, as: "tutor", bulk: true };
      }

      for (const w of pending) {
        const s = roster.find((x) => x.key === w.student)!;
        const p = profiles.get(s.key)!;
        const r = rng(`family:${s.key}:${week}`);
        const send = sendAt(week);
        w.deliverAt =
          w.approval!.at.getTime() > send.getTime() ? plusMinutes(w.approval!.at, 5) : send;
        w.openedAt = openedAt(w.deliverAt, week, p.open, r);
        const canReply =
          w.openedAt !== null && !input.noReply.has(`${s.key}:${week}`) && s.guardians.length > 0;
        const replyRate = w.hard ? 0.5 : p.replyRate;
        if (canReply && r.chance(replyRate)) {
          const from = r.pick(s.guardians);
          const created = plusMinutes(w.openedAt!, r.int(3, 240));
          if (created.getTime() < NOW - 60 * 60_000) {
            const text = w.hard
              ? r.pick(HARD_REPLIES)
              : voice(r.pick(REPLIES[ctx.section.stage]), s.pronoun, r);
            // Most replies are read the next school morning. The rest wait for the 18 h
            // reminder and are read the school morning after it. Only the recent ones are
            // still unread on the demo day: a tutor does not leave a reply from April unread.
            const prompt = r.chance(w.hard ? 1 : 0.85);
            const reminder = plusMinutes(created, 18 * 60 + r.int(1, 50));
            const ackAt = nextSchoolMorning(limaDay(prompt ? created : reminder), r);
            const acked = ackAt.getTime() < NOW;
            w.reply = {
              from,
              text,
              at: created,
              ackBy: acked ? tutor : null,
              ackAt: acked ? ackAt : null,
              reminderAt: prompt && acked ? null : reminder,
            };
          }
        }
        windows.push(w);
      }
    }

    // ── This week, for the sections whose week in progress is generated ──────────────
    if (input.currentWeekSections.has(sectionKey)) {
      for (const s of roster) {
        const r = rng(`current:${s.key}`);
        const state = r.weighted({ sin_momento: 30, capturado: 12, listo: 58 });
        if (state === "sin_momento") {
          windows.push({
            student: s.key,
            week: CURRENT_WEEK,
            hard: false,
            status: "sin_momento",
            draftedBy: null,
            observedOn: null,
            pdp: null,
            moment: null,
            question: null,
            behind: [],
          });
          continue;
        }
        const dow = r.int(1, 3);
        const observedOn = addDays(weekStart(CURRENT_WEEK), dow - 1);
        const captured = at(observedOn, r.int(9, 14), r.int(0, 59));
        if (state === "capturado") {
          windows.push({
            student: s.key,
            week: CURRENT_WEEK,
            hard: false,
            status: "capturado",
            draftedBy: null,
            observedOn: null,
            pdp: null,
            moment: null,
            question: null,
            behind: [],
            capture: {
              staff: tutor,
              createdAt: captured,
              audio: true,
              seconds: r.int(110, 296) / 10,
              transcript: null,
              transcribedAt: null,
              observedOn,
            },
          });
          continue;
        }
        const c = content(s, pickEntry(s, CURRENT_WEEK));
        const pipeline = ctx.section.stage !== "global_secondary";
        windows.push({
          student: s.key,
          week: CURRENT_WEEK,
          hard: false,
          status: "listo",
          draftedBy: pipeline ? "pipeline" : "student",
          observedOn,
          pdp: c.pdp,
          moment: c.moment,
          childWords: c.childWords,
          childAgreed: c.childAgreed,
          question: c.question,
          tutorLine: c.tutorLine,
          behind: c.behind,
          capture: {
            staff: tutor,
            createdAt: captured,
            audio: pipeline,
            seconds: pipeline ? r.int(110, 296) / 10 : null,
            transcript: c.moment,
            transcribedAt: plusMinutes(captured, 1),
            observedOn,
          },
          runs: pipeline ? [{ outcome: "listo", createdAt: plusMinutes(captured, 2) }] : [],
        });
      }
    }
  }

  return { windows, goals, markers };
}
