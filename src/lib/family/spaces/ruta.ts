import "server-only";

import { withActor, type Actor } from "@/lib/db";
import { formatShortDate, limaDateKey, limaParts } from "@/lib/format";

import { childIn, MONTHS_LONG, type SpaceChild } from "./child";
import { DELIVERED } from "./sql";
import type { SpacePanelData } from "./types";
import { spaceHref, spaceName } from "./types";

/**
 * Ruta de familias: what the family can do this term, from what the school already holds.
 * The real programme (its modules, sessions and dates) is not in this repository yet
 * (docs/PENDING_SOURCES.md, «Ruta de familias»), so nothing here invents one. What is real:
 * the practice of each month (public.ruta_practices, the same row the Momento links to,
 * fictional in the demo and labelled as an example), the newest Momento of each child with
 * its question for home and whether this guardian has answered it, and the dated events
 * (read on the page through the calendar).
 */

export interface RutaPractice {
  month: number;
  title: string;
  practice: string;
}

export interface RutaChild {
  child: SpaceChild;
  /** The newest delivered Momento: its question for home, and the month practice it carries. */
  latest: {
    id: string;
    day: string;
    question: string;
    task: boolean;
    replied: boolean;
    practiceMonth: number | null;
  } | null;
}

export interface RutaView {
  schoolYear: number | null;
  /** The month of `now` (1–12). */
  month: number;
  /** The school year's months, first to last (from public.weeks). */
  months: number[];
  practices: RutaPractice[];
  children: RutaChild[];
}

async function rutaFor(
  actor: Extract<Actor, { kind: "guardian" }>,
  studentIds: string[] | null,
  now: Date,
) {
  return withActor(actor, async (tx) => {
    const ids = studentIds
      ? studentIds
      : (
          await tx.query<{ id: string }>(
            `select st.id from public.students st
              where st.id in (select app.my_student_ids()) and st.active
              order by st.birth_date nulls last, st.first_name`,
          )
        ).map((r) => r.id);
    const children: RutaChild[] = [];
    for (const id of ids) {
      const child = await childIn(tx, id);
      if (!child) continue;
      const w = await tx.maybeOne<{
        id: string;
        ends_on: string;
        question: string;
        stage_variant: string;
        practice_month: number | null;
        replied: boolean;
      }>(
        `select w.id, wk.ends_on::text as ends_on, w.question, w.stage_variant::text as stage_variant,
                rp.month as practice_month,
                exists (select 1 from public.replies r
                         where r.window_id = w.id and r.guardian_id = $2) as replied
           from public.windows w join public.weeks wk on wk.id = w.week_id
           left join public.ruta_practices rp on rp.id = w.ruta_practice_id
          where w.student_id = $1 and w.status in ${DELIVERED}
            and w.moment is not null and w.question is not null
          order by wk.starts_on desc limit 1`,
        [child.id, actor.id],
      );
      children.push({
        child,
        latest: w
          ? {
              id: w.id,
              day: w.ends_on,
              question: w.question,
              task: w.stage_variant === "early_years",
              replied: Boolean(w.replied),
              practiceMonth: w.practice_month === null ? null : Number(w.practice_month),
            }
          : null,
      });
    }
    const year = children[0]?.child.schoolYear ?? null;
    const practices =
      year === null
        ? []
        : await tx.query<RutaPractice & Record<string, unknown>>(
            `select month, title, practice from public.ruta_practices
              where school_year = $1 order by month`,
            [year],
          );
    const span =
      year === null
        ? null
        : await tx.maybeOne<{ first: string | null; last: string | null }>(
            `select min(starts_on)::text as first, max(ends_on)::text as last
               from public.weeks where school_year = $1`,
            [year],
          );
    const months: number[] = [];
    if (span?.first && span.last) {
      const a = limaParts(span.first);
      const b = limaParts(span.last);
      for (let m = a.month; m <= b.month; m++) months.push(m);
    }
    return {
      schoolYear: year,
      month: limaParts(limaDateKey(now)).month,
      months,
      practices: practices.map((p) => ({ ...p, month: Number(p.month) })),
      children,
    } satisfies RutaView;
  });
}

/** The Ruta for the whole family (the page). */
export async function loadRuta(actor: Actor, now: Date): Promise<RutaView | null> {
  if (actor.kind !== "guardian") return null;
  return rutaFor(actor, null, now);
}

/** The Ruta panel for one child. Pure (unit tested). */
export function rutaPanel(view: RutaView, rc: RutaChild): SpacePanelData {
  const { child, latest } = rc;
  const month = MONTHS_LONG[view.month - 1]!;
  const practice = view.practices.find((p) => p.month === view.month) ?? null;
  const linked =
    latest?.practiceMonth != null
      ? (view.practices.find((p) => p.month === latest.practiceMonth) ?? null)
      : null;
  const shown = linked ?? practice;
  const figure: SpacePanelData["figure"] = {
    kind: "meses",
    months: view.months.map((m) => ({
      label: MONTHS_LONG[m - 1]!.slice(0, 3),
      state: m < view.month ? "hecho" : m === view.month ? "ahora" : "por_venir",
    })),
  };
  const base = {
    key: "ruta" as const,
    name: spaceName("ruta", child.stage),
    href: spaceHref("ruta", child.id, child.stage),
    figure,
  };
  if (!shown) {
    return {
      ...base,
      state: { kind: "sin_registros", label: "Todavía sin práctica" },
      sentence: `Todavía no hay una práctica de ${month} para la familia de ${child.firstName}.`,
      source: "Ruta de familias",
    };
  }
  const shownMonth = MONTHS_LONG[shown.month - 1]!;
  return {
    ...base,
    state: { kind: "en_curso", label: `Práctica de ${shownMonth}` },
    sentence: linked
      ? `El último Momento de ${child.firstName} trae la práctica de ${shownMonth}: «${shown.title}».`
      : `La práctica de ${shownMonth} para su familia: «${shown.title}».`,
    // The practices are the seed's examples until the school's programme arrives
    // (docs/PENDING_SOURCES.md, «Espacios»): the panel says so, as the page does.
    source:
      linked && latest
        ? `Práctica de ejemplo · Momento del ${formatShortDate(latest.day)}`
        : `Práctica de ejemplo · Ruta de familias ${view.schoolYear ?? ""}`.trim(),
  };
}

export async function loadRutaPanel(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<SpacePanelData | null> {
  if (actor.kind !== "guardian") return null;
  const view = await rutaFor(actor, [studentId], now);
  const rc = view.children[0];
  return rc ? rutaPanel(view, rc) : null;
}
