import "server-only";

import { ASCEND_ROUTE_IN, ASCEND_STAGE_LABEL } from "@/lib/ascend/model";
import { ascendSummary } from "@/lib/ascend/copy";
import type { AscendPath } from "@/lib/ascend/path";
import { loadAscend } from "@/lib/ascend/queries";
import type { Actor } from "@/lib/db";
import { formatShortDate, limaParts } from "@/lib/format";

import { loadSpaceChild, MONTHS_LONG, type SpaceChild } from "./child";
import type { SpacePanelData } from "./types";
import { spaceHref, spaceName } from "./types";

/**
 * Futuro is Paradise Ascend: part of Global Secondary, included in its fee. It helps the
 * student decide what comes after school; it does not push them to leave or to stay. For a
 * Global Secondary child the panel reads their path (public.ascend_records, as the guardian);
 * for any other child it says, honestly, that Ascend comes in Global Secondary, and leads to
 * a page that explains it (/futuro/[studentId]), never to an error.
 */

/** «12 de mayo» for a record's day. */
function dayOf(on: string): string {
  const p = limaParts(on);
  return `${p.day} de ${MONTHS_LONG[p.month - 1]}`;
}

/** The sentence for a Global Secondary child. Pure. */
export function ascendSentence(path: AscendPath, name: string): string {
  const decisions = path.routes
    .flatMap((r) => r.decisions.map((d) => ({ ...d, route: r.route })))
    .sort((a, b) => b.on.localeCompare(a.on));
  const last = decisions[0];
  if (last)
    return `${name} anotó una decisión el ${dayOf(last.on)}: estudiar ${ASCEND_ROUTE_IN[last.route]}.`;
  return ascendSummary(path, "familia", name);
}

/** The Futuro panel for a Global Secondary child. Pure. */
export function ascendPanel(child: SpaceChild, path: AscendPath): SpacePanelData {
  const current = path.stages.find((s) => s.state === "actual");
  const records = path.columns.flatMap((c) => c.records).sort((a, b) => b.on.localeCompare(a.on));
  const last = records[0];
  return {
    key: "futuro",
    name: spaceName("futuro", child.stage),
    href: spaceHref("futuro", child.id, child.stage),
    state: current
      ? {
          kind: "en_curso",
          label: child.grade
            ? `${ASCEND_STAGE_LABEL[current.stage]} · ${child.grade}.º`
            : ASCEND_STAGE_LABEL[current.stage],
        }
      : { kind: "al_dia", label: "Paradise Ascend" },
    sentence: ascendSentence(path, child.firstName),
    source: last
      ? `Paradise Ascend · último registro: ${formatShortDate(`${last.on}T12:00:00-05:00`)}`
      : "Paradise Ascend · todavía sin registros",
    figure: {
      kind: "ascend",
      steps: path.stages.map((s) => ({ label: ASCEND_STAGE_LABEL[s.stage], state: s.state })),
      active: true,
    },
  };
}

/** The Futuro panel for a child who is not yet in Global Secondary. Pure. */
export function futuroLaterPanel(child: SpaceChild): SpacePanelData {
  const after =
    child.stage === "global_primary"
      ? "después de 6.º de Global Primary"
      : "después de Global Primary";
  return {
    key: "futuro",
    name: spaceName("futuro", child.stage),
    href: spaceHref("futuro", child.id, child.stage),
    state: { kind: "por_venir", label: "Llega en Global Secondary" },
    sentence: `Paradise Ascend empieza para ${child.firstName} en Global Secondary, ${after}.`,
    source: "Paradise Ascend · incluido en la pensión de Global Secondary",
    figure: {
      kind: "ascend",
      steps: (["se_conoce", "explora", "compara", "decide"] as const).map((s) => ({
        label: ASCEND_STAGE_LABEL[s],
        state: "pendiente" as const,
      })),
      active: false,
    },
  };
}

/** Paradise Ascend records carry their own dates: the request clock is not needed here. */
export async function loadFuturoPanel(
  actor: Actor,
  studentId: string,
): Promise<SpacePanelData | null> {
  const child = await loadSpaceChild(actor, studentId);
  if (!child) return null;
  if (child.stage !== "global_secondary") return futuroLaterPanel(child);
  const view = await loadAscend(actor, studentId);
  return view ? ascendPanel(child, view.path) : futuroLaterPanel(child);
}
