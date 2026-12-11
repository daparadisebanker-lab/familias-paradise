import type { ReactNode } from "react";

import { WorldSpacePanel, WorldSpacePanelSkeleton } from "@/components/espacios";
import { SpaceRing } from "@/components/vivo/SpaceRing";
import type { Actor } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { loadSpacePanels } from "@/lib/family/spaces";
import { SPACE_KEYS, type SpaceKey } from "@/lib/family/spaces/types";

/**
 * The change kinds the live demo (v2 §6) marks on each space's panel: the records each
 * panel's sentence is read from. Spaces with no live record carry none.
 */
const SPACE_LIVE: Partial<Record<SpaceKey, string>> = {
  bienestar: "asistencia",
  aprendizajes: "evidencia resultado",
  futuro: "ascend",
  comunicacion: "respuesta conversacion",
  comunidad: "evento",
};

/**
 * The world's second surface, in its own rhythm: Early Years' full jade on the wide first
 * panel and the fourth, Global Primary's ground on every third module, Global Secondary all
 * night (its panels open under a yellow hairline instead).
 */
export function worldTone(stage: Stage, i: number): "alt" | undefined {
  if (stage === "early_years") return i === 0 || i === 3 ? "alt" : undefined;
  if (stage === "global_primary") return i % 3 === 2 ? "alt" : undefined;
  return undefined;
}

/** Where the stage mark's step is cut: the first panel; in Global Secondary, the fourth. */
function hasStep(stage: Stage, i: number): boolean {
  return stage === "global_secondary" ? i === 3 : i === 0;
}

/**
 * The eight spaces of one child, as the world's own panels (WorldSpacePanel), each from its
 * own read as the guardian. A loader that fails gives its panel a plain «No disponible
 * ahora» state instead of taking the world down (loadSpacePanels). Above the panels, beside
 * the section's heading (`head`), the ring of the same eight spaces (the «vivo» kit's
 * component 6): each segment's shape is the panel's state, and the ring carries no score.
 */
export async function WorldPanels({
  actor,
  now,
  child,
  head,
}: {
  actor: Actor;
  now: Date;
  child: { id: string; firstName: string; stage: Stage };
  head: ReactNode;
}) {
  const panels = await loadSpacePanels(actor, child, now);
  return (
    <>
      <div className="fp-v-split fp-v-split-ring">
        {head}
        <SpaceRing name={child.firstName} stage={child.stage} spaces={panels} />
      </div>
      <SpacesList panels={panels} child={child} />
    </>
  );
}

function SpacesList({
  panels,
  child,
}: {
  panels: Awaited<ReturnType<typeof loadSpacePanels>>;
  child: { id: string; firstName: string; stage: Stage };
}) {
  return (
    <ul className="fp-spaces-grid" aria-label={`Espacios de ${child.firstName}`}>
      {panels.map((p, i) => (
        <li key={p.key} data-live-kinds={SPACE_LIVE[p.key]} data-live-student={child.id}>
          <WorldSpacePanel
            panel={p}
            stage={child.stage}
            tone={worldTone(child.stage, i)}
            step={hasStep(child.stage, i)}
            index={i + 2}
          />
        </li>
      ))}
    </ul>
  );
}

/** The panels' shapes while they load, on the world's surfaces, in the world's grid. */
export function WorldPanelsSkeleton({ stage, head }: { stage?: Stage; head?: ReactNode }) {
  return (
    <>
      {head}
      <SkeletonList stage={stage} />
    </>
  );
}

function SkeletonList({ stage }: { stage?: Stage }) {
  return (
    <ul className="fp-spaces-grid" aria-hidden="true">
      {SPACE_KEYS.map((key, i) => (
        <li key={key}>
          <WorldSpacePanelSkeleton tone={stage ? worldTone(stage, i) : undefined} />
        </li>
      ))}
    </ul>
  );
}
