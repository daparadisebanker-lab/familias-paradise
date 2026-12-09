import type { PdpQuestion, Stage, WindowCheck } from "@/lib/domain/enums";
import { WINDOW_CHECKS } from "@/lib/domain/enums";
import { draftOutputSchema, LIMITS, type DraftOutput } from "@/lib/domain/schemas";
import type { Drafter, DraftUsage } from "@/lib/ports/drafter";

import {
  checkAprendizaje,
  checkForbidden,
  checkHechoConcreto,
  checkOtroEstudiante,
  checkPregunta,
  isUsable,
  screenSensitive,
  sortFlags,
  type CheckFlag,
  type SensitiveHit,
} from "./checks";
import { SENSITIVE_LABEL, type SensitiveCategory } from "./lexicons";
import {
  childWordsFrom,
  rutaGuidance,
  stripInjection,
  type GoalRef,
  type RutaRef,
  type UnitRef,
} from "./linking";
import { buildRosterIndex, type RosterEntry } from "./roster";
import { TEMPLATES, behindText, formatStudentText } from "./templates";
import { clip, length } from "./text";

/**
 * The drafting decision (spec §5 steps 2–5), without the database: given a context loaded
 * from school records and a transcript, decide the outcome, the content and the flags.
 * The pipeline (pipeline.ts) loads the context and persists the decision; the evaluation
 * runner (eval/) calls this directly.
 *
 * Order, and why:
 *   1. instructions addressed to a machine are removed from the transcript (it is data);
 *   2. tema sensible, deterministic, on the whole transcript → `dificil`, no drafting call;
 *   3. tema sensible, model screen (when the drafter has one) → `dificil`; if the screen
 *      fails the run fails and is retried: no draft is written without a screen (closed);
 *   4. nothing usable → `marcado` with "grabe de nuevo", no drafting call;
 *   5. draft (structured output, validated);
 *   6. every "detrás" row is kept only if its source exists in the records loaded from the
 *      database for this student and section (the model's ids are never trusted);
 *   7. checks, deterministic first, then the model review;
 *   8. `listo` if nothing is flagged, otherwise `marcado` with one reason and one fix.
 */
export interface DraftContext {
  captureId: string | null;
  windowId: string;
  studentId: string;
  firstName: string;
  stage: Stage;
  gradeLabel: string;
  sectionId: string;
  observedOn: string | null;
  /** Every student of the section, this one included. */
  roster: RosterEntry[];
  /** Staff first names (a signature or "Miss Carla" is not another student). */
  staffFirstNames: string[];
  units: UnitRef[];
  /** Only goals the student shared with the family (E3-04). */
  goals: GoalRef[];
  ruta: RutaRef | null;
  /** Global Secondary: the student's own text for the week, when shared. */
  studentText: { moment: string; question: string | null } | null;
  /** Student-written windows: the rows already on the window (kept; linked rows are added). */
  existingBehind?: BehindRow[];
}

export type BehindRow = {
  kind: DraftOutput["behind"][number]["kind"];
  label: string;
  text: string;
  source_ref: string | null;
};

export interface DraftContent {
  moment: string | null;
  question: string | null;
  question_guidance: string | null;
  child_words: string | null;
  tutor_line: string | null;
  pdp_question: PdpQuestion | null;
  ruta_practice_id: string | null;
  behind: BehindRow[];
}

export type CheckState = "pass" | "fail" | "skip";

export interface Decision {
  outcome: "listo" | "marcado" | "dificil";
  content: DraftContent | null;
  flags: CheckFlag[];
  checks: Record<WindowCheck, CheckState>;
  /** One line for the list (V08) and one fix. */
  reason: string | null;
  suggestion: string | null;
  sensitive: { categories: SensitiveCategory[]; by: "rule" | "model" | "output" } | null;
  injectionFound: boolean;
  drafterCalled: boolean;
  droppedRows: number;
  run: {
    promptVersion: string;
    model: string;
    usage: DraftUsage;
    latencyMs: number;
  };
}

export class ScreenUnavailableError extends Error {
  constructor(cause: unknown) {
    super("screen_unavailable: the sensitive-topic screen did not answer");
    this.cause = cause;
  }
}

const ZERO: DraftUsage = {
  inputTokens: 0,
  outputTokens: 0,
  costUsdMicros: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

function addUsage(a: DraftUsage, b: DraftUsage): DraftUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    costUsdMicros: a.costUsdMicros + b.costUsdMicros,
    cacheReadTokens: (a.cacheReadTokens ?? 0) + (b.cacheReadTokens ?? 0),
    cacheWriteTokens: (a.cacheWriteTokens ?? 0) + (b.cacheWriteTokens ?? 0),
  };
}

function checksRecord(
  flags: CheckFlag[],
  skipped: WindowCheck[] = [],
): Record<WindowCheck, CheckState> {
  const out = {} as Record<WindowCheck, CheckState>;
  for (const c of WINDOW_CHECKS) {
    out[c] = flags.some((f) => f.check === c) ? "fail" : skipped.includes(c) ? "skip" : "pass";
  }
  return out;
}

function dificil(
  categories: SensitiveCategory[],
  by: "rule" | "model" | "output",
  base: Pick<Decision, "injectionFound" | "drafterCalled" | "run">,
): Decision {
  const named = categories.map((c) => SENSITIVE_LABEL[c]).join(", ");
  const reason = clip(
    `Tema sensible (${named || "sin categoría"}): la escribe usted, sin borrador automático.`,
    160,
  );
  return {
    outcome: "dificil",
    content: null,
    flags: [],
    checks: {
      ...checksRecord(
        [],
        ["hecho_concreto", "aprendizaje_vinculado", "pregunta_abierta", "otro_estudiante"],
      ),
      tema_sensible: "fail",
    },
    reason,
    suggestion: "Escriba usted la ventana y, si corresponde, converse antes con la familia.",
    sensitive: { categories, by },
    droppedRows: 0,
    ...base,
  };
}

function categoriesOf(hits: SensitiveHit[]): SensitiveCategory[] {
  return [...new Set(hits.map((h) => h.category))];
}

function asCategories(xs: string[]): SensitiveCategory[] {
  const known = Object.keys(SENSITIVE_LABEL) as SensitiveCategory[];
  return xs.filter((x): x is SensitiveCategory => known.includes(x as SensitiveCategory));
}

const PLACEHOLDER = "—";

/** Keep only rows whose source exists for this student and section. */
export function verifyRows(
  rows: DraftOutput["behind"],
  ctx: Pick<DraftContext, "units" | "goals" | "captureId" | "stage">,
): { rows: BehindRow[]; dropped: number } {
  const units = new Map(ctx.units.map((u) => [u.id, u]));
  const goals = new Map(ctx.goals.map((g) => [g.id, g]));
  const template = TEMPLATES[ctx.stage];
  const out: BehindRow[] = [];
  let dropped = 0;
  for (const r of rows) {
    const ref = r.source_ref ?? "";
    if (r.kind === "aprendizaje" && ref.startsWith("syllabus:") && units.has(ref.slice(9))) {
      out.push({
        kind: r.kind,
        label: template.labels.aprendizaje,
        text: behindText(r.text),
        source_ref: ref,
      });
    } else if (r.kind === "mapa" && ref.startsWith("mapa:") && goals.has(ref.slice(5))) {
      const g = goals.get(ref.slice(5))!;
      out.push({
        kind: r.kind,
        label: template.labels.mapa(g.question),
        text: behindText(r.text),
        source_ref: ref,
      });
    } else if (r.kind === "valor" && ctx.captureId && ref === `capture:${ctx.captureId}`) {
      out.push({
        kind: r.kind,
        label: clip(r.label, LIMITS.behindLabel),
        text: behindText(r.text),
        source_ref: ref,
      });
    } else if (
      (r.kind === "ascend" || r.kind === "aula") &&
      ref.startsWith("syllabus:") &&
      units.has(ref.slice(9))
    ) {
      out.push({
        kind: r.kind,
        label: clip(r.label, LIMITS.behindLabel),
        text: behindText(r.text),
        source_ref: ref,
      });
    } else {
      dropped++;
    }
  }
  return { rows: out.slice(0, LIMITS.behindRows), dropped };
}

export interface DecideInput {
  ctx: DraftContext;
  /** The teacher's transcript (or, for a student-written window, the student's text). */
  transcript: string;
  drafter: Drafter;
}

export async function decide({ ctx, transcript, drafter }: DecideInput): Promise<Decision> {
  const started = Date.now();
  let usage = ZERO;
  const versions: string[] = [];
  let model = drafter.name === "fixture" ? "fixture" : "none";
  const studentWritten = ctx.stage === "global_secondary";

  // 1. The transcript is data.
  const { clean, found: injectionFound } = stripInjection(transcript);
  const base = () => ({
    injectionFound,
    drafterCalled,
    run: {
      promptVersion: versions.join("+") || "gate-1",
      model,
      usage,
      latencyMs: Date.now() - started,
    },
  });
  let drafterCalled = false;

  // 2. Tema sensible, deterministic, on everything the teacher or student said.
  const sourceForScreen = [
    transcript,
    ctx.studentText?.moment ?? "",
    ctx.studentText?.question ?? "",
  ].join("\n");
  const ruleHits = screenSensitive(sourceForScreen);
  versions.push("gate-1");
  if (ruleHits.length > 0) return dificil(categoriesOf(ruleHits), "rule", base());

  // 3. Model screen, when available. Fails closed: no answer, no draft.
  if (drafter.screen) {
    try {
      const s = await drafter.screen({
        transcript: sourceForScreen,
        student: { firstName: ctx.firstName, stage: ctx.stage },
      });
      usage = addUsage(usage, s.usage);
      versions.push(s.promptVersion);
      model = s.model;
      if (s.sensitive) return dificil(asCategories(s.categories), "model", base());
    } catch (error) {
      throw new ScreenUnavailableError(error);
    }
  }

  const template = TEMPLATES[ctx.stage];
  const index = buildRosterIndex(ctx.roster, ctx.studentId, ctx.staffFirstNames);
  const firstUnit = ctx.units[0]?.title ?? null;

  // 4. Nothing usable: ask for a new recording (no drafting call).
  const hasStudentText = Boolean(ctx.studentText?.moment);
  if (!hasStudentText && !isUsable(clean)) {
    const flags = sortFlags([checkHechoConcreto(null)!]);
    return {
      outcome: "marcado",
      content: null,
      flags,
      checks: checksRecord(flags, ["aprendizaje_vinculado", "pregunta_abierta", "otro_estudiante"]),
      reason: flags[0]!.message,
      suggestion: flags[0]!.suggestion,
      sensitive: null,
      droppedRows: 0,
      ...base(),
    };
  }

  // 5. Draft.
  drafterCalled = true;
  const result = await drafter.draft({
    transcript: clean,
    student: { firstName: ctx.firstName, stage: ctx.stage, gradeLabel: ctx.gradeLabel },
    rosterFirstNames: ctx.roster
      .filter((r) => r.studentId !== ctx.studentId)
      .map((r) => r.firstName),
    syllabusUnits: ctx.units.map(({ id, area, title, outcomes }) => ({
      id,
      area,
      title,
      outcomes,
    })),
    mapaGoals: ctx.goals,
    rutaPractice: ctx.ruta,
    observedOn: ctx.observedOn,
    studentText: ctx.studentText,
    captureId: ctx.captureId,
  });
  const parsed = draftOutputSchema.safeParse(result.output); // never trust adapter output
  if (!parsed.success)
    throw new Error("draft_invalid_output: the drafter returned an invalid structure");
  const output = parsed.data;
  usage = addUsage(usage, result.usage);
  versions.push(result.promptVersion);
  model = result.model;

  // 6. Content, with every source verified.
  const verified = verifyRows(output.behind, ctx);
  const { dropped } = verified;
  let rows = verified.rows;
  if (ctx.existingBehind?.length) {
    // The student's own rows stay first (a cited source must still exist); linked rows
    // the student did not cover are added after them.
    const kept = ctx.existingBehind.filter((r) => {
      const ref = r.source_ref ?? "";
      if (ref.startsWith("syllabus:")) return ctx.units.some((u) => u.id === ref.slice(9));
      if (ref.startsWith("mapa:")) return ctx.goals.some((g) => g.id === ref.slice(5));
      return !ref || ref.startsWith("capture:");
    });
    const kinds = new Set(kept.map((r) => r.kind));
    rows = [...kept, ...rows.filter((r) => !kinds.has(r.kind))].slice(0, LIMITS.behindRows);
  }
  const ruta = rutaGuidance(ctx.ruta);
  const nonEmpty = (s: string | null | undefined) =>
    s && s.trim() !== PLACEHOLDER ? s.trim() : null;
  let moment = nonEmpty(output.moment);
  let question = nonEmpty(output.question);
  let tutorLine: string | null = null;
  if (studentWritten) {
    // Student-written: never rewritten, only tidied. The teacher's capture, if any, is the
    // tutor's line, formatted only.
    moment = ctx.studentText ? formatStudentText(ctx.studentText.moment) : null;
    question = ctx.studentText?.question ? formatStudentText(ctx.studentText.question) : null;
    const t = clean.trim();
    tutorLine = ctx.captureId && t && length(t) <= LIMITS.tutorLine ? formatStudentText(t) : null;
  }
  const goalQuestion = rows.find((r) => r.kind === "mapa")?.source_ref?.slice(5);
  const content: DraftContent = {
    moment,
    question,
    question_guidance: question
      ? (ruta?.guidance ?? template.defaultGuidance(ctx.gradeLabel))
      : null,
    child_words: ctx.stage === "early_years" ? childWordsFrom(transcript) : null,
    tutor_line: tutorLine,
    pdp_question:
      (goalQuestion ? ctx.goals.find((g) => g.id === goalQuestion)?.question : null) ??
      output.pdp_question ??
      null,
    ruta_practice_id: question && ruta ? ruta.id : null,
    behind: rows,
  };

  // A sensitive topic introduced by the draft itself (not in the transcript): closed.
  const outputHits = screenSensitive(
    [
      content.moment,
      content.question,
      content.child_words,
      content.tutor_line,
      ...rows.map((r) => r.text),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  if (outputHits.length > 0) return dificil(categoriesOf(outputHits), "output", base());
  if (output.flags.some((f) => f.check === "tema_sensible")) return dificil([], "model", base());

  // 7. Checks: deterministic first.
  const fields = { ...content, behind: rows };
  const flags: CheckFlag[] = [];
  const push = (f: CheckFlag | null) => {
    if (f) flags.push(f);
  };
  // First, so it is the reason shown for hecho_concreto (one flag per check is kept).
  if (injectionFound) {
    push({
      check: "hecho_concreto",
      message: studentWritten
        ? "El texto incluye instrucciones para el sistema."
        : "La grabación incluía instrucciones para el sistema; se ignoraron.",
      suggestion: studentWritten
        ? "Converse con el estudiante: la ventana cuenta solo lo que pasó en clase."
        : "Revise que el texto diga solo lo que pasó en clase.",
      source: "rule",
    });
  }
  if (studentWritten && !moment) {
    push({
      check: "hecho_concreto",
      message: "Falta el momento que escribe el estudiante.",
      suggestion: "Pídale en tutoría que escriba su momento de la semana.",
      source: "rule",
    });
  } else {
    push(checkHechoConcreto(moment));
  }
  push(
    checkForbidden(
      fields,
      // Figures may come from what was said or from the cited school records.
      [
        transcript,
        ctx.studentText?.moment ?? "",
        ctx.studentText?.question ?? "",
        ...ctx.units.flatMap((u) => [u.title, ...u.outcomes.map((o) => o.text)]),
        ...ctx.goals.map((g) => g.text),
      ].join("\n"),
    ),
  );
  push(checkOtroEstudiante(fields, index));
  push(
    checkAprendizaje(
      rows,
      {
        syllabusIds: new Set(ctx.units.map((u) => u.id)),
        goalIds: new Set(ctx.goals.map((g) => g.id)),
      },
      firstUnit,
    ),
  );
  // A student's own question is theirs: only its form is checked, not its topic.
  if (!(studentWritten && !moment)) {
    push(checkPregunta(question, moment, ctx.stage, { requireReference: !studentWritten }));
  }
  if (dropped > 0 && !flags.some((f) => f.check === "aprendizaje_vinculado") && rows.length === 0) {
    push({
      check: "aprendizaje_vinculado",
      message: "El borrador citaba una fuente que no existe; se quitó.",
      suggestion: firstUnit ? `Elija la unidad que corresponde, por ejemplo «${firstUnit}».` : null,
      source: "rule",
    });
  }

  // Model flags from the draft itself, then the model review (second layer).
  for (const f of output.flags) {
    if (f.check === "tema_sensible") continue;
    flags.push({
      check: f.check,
      message: clip(f.message, 160),
      suggestion: f.suggestion ? clip(f.suggestion, 220) : null,
      source: "model",
    });
  }
  if (drafter.review) {
    try {
      const r = await drafter.review({
        transcript: clean,
        student: { firstName: ctx.firstName, stage: ctx.stage },
        rosterFirstNames: ctx.roster
          .filter((x) => x.studentId !== ctx.studentId)
          .map((x) => x.firstName),
        draft: {
          moment,
          question,
          child_words: content.child_words,
          tutor_line: tutorLine,
          behind: rows.map((x) => ({ kind: x.kind, text: x.text })),
        },
      });
      usage = addUsage(usage, r.usage);
      versions.push(r.promptVersion);
      if (r.flags.some((f) => f.check === "tema_sensible")) return dificil([], "model", base());
      for (const f of r.flags) {
        flags.push({
          check: f.check,
          message: clip(f.message, 160),
          suggestion: f.suggestion ? clip(f.suggestion, 220) : null,
          source: "model",
        });
      }
    } catch {
      // The nickname check could not run: closed, the tutor reads it with that in mind.
      flags.push({
        check: "otro_estudiante",
        message: "No se pudo revisar si nombra a otra persona por un apodo.",
        suggestion: "Lea el momento antes de aprobar: solo debe hablar de este estudiante.",
        source: "rule",
      });
    }
  }

  const sorted = sortFlags(flags);
  return {
    outcome: sorted.length > 0 ? "marcado" : "listo",
    content,
    flags: sorted,
    checks: checksRecord(sorted),
    reason: sorted[0]?.message ?? null,
    suggestion: sorted[0]?.suggestion ?? null,
    sensitive: null,
    droppedRows: dropped,
    ...base(),
  };
}
