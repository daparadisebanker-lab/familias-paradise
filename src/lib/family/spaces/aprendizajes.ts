import "server-only";

import { bimesterName } from "@/lib/academics/bimesters";
import { withActor, type Actor } from "@/lib/db";
import { formatShortDate, limaInstant, numberWord } from "@/lib/format";

import { childIn, joinWords, schoolTermIn, type SchoolTerm, type SpaceChild } from "./child";
import type { SpacePanelData } from "./types";
import { spaceHref, spaceName } from "./types";

/**
 * The Aprendizajes panel: the evidence teachers recorded for the child this bimester, per
 * subject (public.learning_evidence, read as the guardian). The page itself is
 * /aprendizajes/[studentId] (src/components/academico/LearningPage.tsx). Counts only: no
 * averages, no comparison with anyone.
 */

export interface EvidenceCount {
  subject: string;
  n: number;
  /** Recorded since Monday of this week. */
  fresh: number;
}

export interface AprendizajesSummary {
  child: SpaceChild;
  term: SchoolTerm;
  /** Every subject of the child's grade, in the curriculum's order. */
  subjects: EvidenceCount[];
  newest: { at: Date; by: string | null } | null;
}

export async function loadAprendizajesSummary(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<AprendizajesSummary | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, async (tx) => {
    const child = await childIn(tx, studentId);
    if (!child) return null;
    const term = await schoolTermIn(tx, now, child.schoolYear);
    const subjects = await tx.query<{ id: string; name: string }>(
      `select id, name from public.curriculum_subjects
        where stage = $1 and grade = app.section_grade($2) order by position`,
      [child.stage, child.gradeLabel],
    );
    const evidence = await tx.query<{
      subject_id: string;
      recorded_at: Date | string;
      recorded_by: string | null;
    }>(
      `select e.subject_id, e.recorded_at, sf.display_name as recorded_by
         from public.learning_evidence e left join public.staff sf on sf.id = e.recorded_by
        where e.student_id = $1 and e.bimester = $2`,
      [child.id, term.bimester],
    );
    const since = limaInstant(term.monday, 0).getTime();
    const counts = subjects.map((s) => {
      const mine = evidence.filter((e) => e.subject_id === s.id);
      return {
        subject: s.name,
        n: mine.length,
        fresh: mine.filter((e) => new Date(e.recorded_at).getTime() >= since).length,
      };
    });
    const newest = evidence
      .map((e) => ({ at: new Date(e.recorded_at), by: e.recorded_by }))
      .sort((a, b) => b.at.getTime() - a.at.getTime())[0];
    return { child, term, subjects: counts, newest: newest ?? null };
  });
}

const evidences = (n: number, capital = false) =>
  `${numberWord(n, capital)} ${n === 1 ? "evidencia" : "evidencias"}`;
const nuevas = (n: number) => (n === 1 ? "nueva" : "nuevas");
const subjectsWord = (n: number) => (n === 1 ? "un curso" : `${numberWord(n, false, "m")} cursos`);

/** The panel from the counts. Pure (unit tested). */
export function aprendizajesPanel(s: AprendizajesSummary): SpacePanelData {
  const { child, term } = s;
  const total = s.subjects.reduce((a, c) => a + c.n, 0);
  const fresh = s.subjects.filter((c) => c.fresh > 0);
  const freshTotal = fresh.reduce((a, c) => a + c.fresh, 0);
  const withAny = s.subjects.filter((c) => c.n > 0);
  const bimester = bimesterName(term.bimester);
  let sentence: string;
  let state: SpacePanelData["state"];
  if (freshTotal > 0) {
    sentence =
      fresh.length === 1
        ? `${evidences(freshTotal, true)} ${nuevas(freshTotal)} en ${fresh[0]!.subject}.`
        : `${evidences(freshTotal, true)} ${nuevas(freshTotal)} esta semana, en ${joinWords(fresh.map((c) => c.subject))}.`;
    state = { kind: "nuevo", label: "Nuevo desde el lunes" };
  } else if (total > 0) {
    sentence = `${evidences(total, true)} en ${subjectsWord(withAny.length)} en lo que va del ${bimester}.`;
    state = { kind: "al_dia", label: "Al día" };
  } else {
    sentence = `Todavía no hay evidencias registradas en el ${bimester}.`;
    state = { kind: "sin_registros", label: "Todavía sin registros" };
  }
  return {
    key: "aprendizajes",
    name: spaceName("aprendizajes", child.stage),
    href: spaceHref("aprendizajes", child.id, child.stage),
    state,
    sentence,
    source: s.newest
      ? `Registrado por ${s.newest.by ?? "el colegio"} · ${formatShortDate(s.newest.at)}`
      : `Registro de aprendizajes · ${bimester}`,
    figure: {
      kind: "evidencias",
      columns: s.subjects.map((c) => ({ n: c.n, fresh: c.fresh })),
      cap: 6,
    },
  };
}

export async function loadAprendizajesPanel(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<SpacePanelData | null> {
  const s = await loadAprendizajesSummary(actor, studentId, now);
  return s ? aprendizajesPanel(s) : null;
}
