import "server-only";

import { withActor, type Actor } from "@/lib/db";
import { MAPA_PROGRESS_LABEL, PDP_LABEL, PDP_QUESTIONS } from "@/lib/domain/enums";
import type { MapaProgress, PdpQuestion } from "@/lib/domain/enums";
import { formatShortDate, formatThreadLabel, limaDateKey, numberWord } from "@/lib/format";
import { weekAxis, type AxisWeek } from "@/lib/viz";

import { childIn, joinWords, type SpaceChild } from "./child";
import { DELIVERED } from "./sql";
import type { SpacePanelData } from "./types";
import { spaceHref, spaceName } from "./types";

/**
 * The family's reading of the Mapa Personal («Mi camino» in Early Years): only the goals the
 * student chose to share. Row-level security decides (policy mapa_goals_select: a guardian
 * reads a goal only when shared_with_family is true) and the query names the rule again, so
 * a policy change could never put a private goal here. A private goal is not counted, not
 * hinted at and not drawn: the family sees what the student shares, and that the student
 * decides. The weeks a delivered Momento spoke of a shared goal are the «detrás» rows of
 * kind `mapa` whose source_ref names that goal (the record, never a guess from the words).
 */

export interface FamilyGoal {
  id: string;
  question: PdpQuestion;
  text: string;
  progress: MapaProgress;
  progressLabel: string;
  updatedAt: Date;
  /** Delivered Momentos that spoke of this goal, oldest first. */
  momentos: { id: string; week: number; label: string; moment: string }[];
}

export interface FamilyMapa {
  child: SpaceChild;
  /** «Mapa Personal», or «Mi camino» in Early Years. */
  name: string;
  goals: FamilyGoal[];
  /** The school year's weeks, for the goal paths. */
  weeks: AxisWeek[];
  today: number | null;
}

const ORDER = PDP_QUESTIONS as readonly PdpQuestion[];

export async function loadFamilyMapa(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<FamilyMapa | null> {
  if (actor.kind !== "guardian") return null;
  return withActor(actor, async (tx) => {
    const child = await childIn(tx, studentId);
    if (!child) return null;
    const goals = await tx.query<{
      id: string;
      question: PdpQuestion;
      text: string;
      progress: MapaProgress;
      updated_at: Date | string;
    }>(
      `select id, question, text, progress, updated_at from public.mapa_goals
        where student_id = $1 and shared_with_family order by created_at`,
      [child.id],
    );
    const refs = goals.map((g) => `mapa:${g.id}`);
    const links = refs.length
      ? await tx.query<{
          id: string;
          number: number;
          ends_on: string;
          moment: string;
          source_ref: string;
        }>(
          `select w.id, wk.number, wk.ends_on::text as ends_on, w.moment, b.source_ref
             from public.window_behind b
             join public.windows w on w.id = b.window_id
             join public.weeks wk on wk.id = w.week_id
            where w.student_id = $1 and w.status in ${DELIVERED} and w.moment is not null
              and b.kind = 'mapa' and b.source_ref = any($2::text[])
            order by wk.number`,
          [child.id, refs],
        )
      : [];
    const weekRows = await tx.query<{
      number: number;
      starts_on: string;
      ends_on: string;
      is_holiday: boolean;
      holiday_label: string | null;
    }>(
      `select number, starts_on::text as starts_on, ends_on::text as ends_on, is_holiday,
              holiday_label
         from public.weeks where school_year = $1 order by number`,
      [child.schoolYear],
    );
    const today = limaDateKey(now);
    const begun = weekRows.filter((w) => w.starts_on <= today);
    const inYear = weekRows.length > 0 && today <= weekRows.at(-1)!.ends_on;
    const todayWeek = inYear ? (begun.at(-1)?.number ?? 0) : null;
    return {
      child,
      name: spaceName("mapa", child.stage),
      goals: goals
        .map((g) => ({
          id: g.id,
          question: g.question,
          text: g.text,
          progress: g.progress,
          progressLabel: MAPA_PROGRESS_LABEL[g.progress],
          updatedAt: new Date(g.updated_at),
          momentos: links
            .filter((l) => l.source_ref === `mapa:${g.id}`)
            .map((l) => ({
              id: l.id,
              week: Number(l.number),
              label: formatThreadLabel({ number: Number(l.number), ends_on: l.ends_on }),
              moment: l.moment,
            })),
        }))
        .sort((a, b) => ORDER.indexOf(a.question) - ORDER.indexOf(b.question)),
      weeks: weekAxis(weekRows, todayWeek),
      today: todayWeek,
    };
  });
}

/**
 * The panel from the shared goals. Pure (unit tested). A goal carries no date the family
 * can rely on (the student shares and stops sharing at any time), so the sentence is dated
 * as of today, and by the newest Momento that spoke of a shared goal when there is one.
 */
export function mapaPanel(m: FamilyMapa, now: Date): SpacePanelData {
  const { child, goals } = m;
  const name = child.firstName;
  const n = goals.length;
  const total = Math.max(1, m.weeks.length);
  const place = (week: number) => (week - 0.5) / total;
  const spoke = goals.flatMap((g) => g.momentos).sort((a, b) => b.week - a.week)[0];
  return {
    key: "mapa",
    name: m.name,
    href: spaceHref("mapa", child.id, child.stage),
    state:
      n === 0
        ? { kind: "sin_registros", label: `Lo decide ${name}` }
        : { kind: "al_dia", label: `Lo decide ${name}` },
    sentence:
      n === 0
        ? `${name} todavía no comparte metas con ustedes.`
        : `${name} comparte ${numberWord(n)} ${n === 1 ? "meta" : "metas"} con ustedes: ${joinWords(goals.map((g) => PDP_LABEL[g.question]))}.`,
    source: spoke
      ? `Lo que ${name} comparte · al ${formatShortDate(now)} · Momento ${spoke.label}`
      : `Lo que ${name} comparte · al ${formatShortDate(now)}`,
    figure: {
      kind: "metas",
      lanes: ORDER.map((question) => {
        const mine = goals.filter((g) => g.question === question);
        return {
          question,
          shared: mine.length > 0,
          marks: mine.flatMap((g) => g.momentos.map((x) => place(x.week))),
        };
      }),
      today: m.today === null ? null : Math.min(1, m.today / total),
    },
  };
}

export async function loadMapaPanel(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<SpacePanelData | null> {
  const m = await loadFamilyMapa(actor, studentId, now);
  return m ? mapaPanel(m, now) : null;
}
