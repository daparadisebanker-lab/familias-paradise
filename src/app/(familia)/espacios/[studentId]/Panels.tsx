import { WorldSpacePanel, WorldSpacePanelSkeleton } from "@/components/espacios";
import type { Actor } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { loadSpacePanels } from "@/lib/family/spaces";
import { SPACE_KEYS } from "@/lib/family/spaces/types";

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
 * ahora» state instead of taking the world down (loadSpacePanels).
 */
export async function WorldPanels({
  actor,
  now,
  child,
}: {
  actor: Actor;
  now: Date;
  child: { id: string; firstName: string; stage: Stage };
}) {
  const panels = await loadSpacePanels(actor, child, now);
  return (
    <ul className="fp-spaces-grid" aria-label={`Espacios de ${child.firstName}`}>
      {panels.map((p, i) => (
        <li key={p.key}>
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
export function WorldPanelsSkeleton({ stage }: { stage?: Stage }) {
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
