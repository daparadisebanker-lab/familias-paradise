import type { Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";

import { runWindowChecks, type CheckFlag } from "./checks";
import { loadRecords } from "./pipeline";
import { buildRosterIndex } from "./roster";

/**
 * The drafting checks on a window as it is now (E4-02 seam): what the review runs after a
 * tutor edits a draft or accepts a suggestion. Same rules as the pipeline
 * (`runWindowChecks`), same context (the section's roster with diminutives, nicknames and
 * last names; the section's syllabus; the student's goals shared with the family), read in
 * the caller's own transaction, so RLS still decides what the caller may read.
 *
 * Differences from a machine draft, on purpose:
 *  - the text was written by a person, so figures in it are theirs: the "no figure the
 *    recording does not contain" rule applies to machine drafts only;
 *  - any unit of the section and any shared goal counts as a link (the pipeline offers the
 *    model the current units only);
 *  - a hard week (`dificil`) is written by the tutor and gets no automatic checks.
 */
export async function recheckWindow(tx: Tx, windowId: string): Promise<CheckFlag[]> {
  const w = await tx.maybeOne<{
    student_id: string;
    stage_variant: string;
    drafted_by: string | null;
    moment: string | null;
    question: string | null;
    child_words: string | null;
    tutor_line: string | null;
    question_guidance: string | null;
    observed_on: string | null;
    section_id: string;
    stage: Stage;
    school_year: number;
    week_number: number;
    transcript: string | null;
  }>(
    `select w.student_id, w.stage_variant::text as stage_variant, w.drafted_by::text as drafted_by,
            w.moment, w.question, w.child_words, w.tutor_line, w.question_guidance,
            to_char(w.observed_on, 'YYYY-MM-DD') as observed_on,
            s.section_id, sec.stage::text as stage, wk.school_year, wk.number as week_number,
            c.transcript
       from public.windows w
       join public.students s on s.id = w.student_id
       join public.sections sec on sec.id = s.section_id
       join public.weeks wk on wk.id = w.week_id
       left join public.captures c on c.id = w.capture_id
      where w.id = $1`,
    [windowId],
  );
  if (!w) throw new Error("window_not_found");
  if (w.stage_variant === "dificil") return [];

  const records = await loadRecords(tx, {
    sectionId: w.section_id,
    studentId: w.student_id,
    observedOn: w.observed_on,
    schoolYear: w.school_year,
    weekNumber: w.week_number,
  });
  const behind = await tx.query<{ kind: string; text: string; source_ref: string | null }>(
    "select kind::text as kind, text, source_ref from public.window_behind where window_id = $1 order by position",
    [windowId],
  );
  const units = await tx.query<{ id: string }>(
    "select id::text as id from public.syllabus_units where section_id = $1",
    [w.section_id],
  );
  const goals = await tx.query<{ id: string }>(
    "select id::text as id from public.mapa_goals where student_id = $1 and shared_with_family",
    [w.student_id],
  );
  const fields = {
    moment: w.moment,
    question: w.question,
    child_words: w.child_words,
    tutor_line: w.tutor_line,
    question_guidance: w.question_guidance,
    behind,
  };
  return runWindowChecks({
    stage: w.stage,
    studentWritten: w.drafted_by === "student",
    fields,
    index: buildRosterIndex(records.roster, w.student_id, records.staffFirstNames),
    allowed: {
      syllabusIds: new Set(units.map((u) => u.id)),
      goalIds: new Set(goals.map((g) => g.id)),
    },
    firstUnitTitle: records.units[0]?.title ?? null,
    figureSource: [
      w.transcript ?? "",
      w.moment ?? "",
      w.question ?? "",
      w.child_words ?? "",
      w.tutor_line ?? "",
      ...behind.map((b) => b.text),
    ].join("\n"),
  });
}
