import { Suspense } from "react";

import { ChildSwitch, SpaceGrid, SpacePanel, SpacePanelSkeleton } from "@/components/espacios";
import type { Actor } from "@/lib/db";
import { STAGE_ATTR, type Stage } from "@/lib/domain/enums";
import { loadSpacePanels } from "@/lib/family/spaces";
import { SPACE_KEYS, SPACE_SURFACE } from "@/lib/family/spaces/types";

/**
 * Inicio · the espacios of one child (owner's brief §2): eight panels with real area, below
 * the week's Momento and the next Momento's date. With several children the panels follow
 * the child chosen in the switch (`/?hijo=<id>#espacios`); the first child otherwise. The
 * panels stream in behind skeletons of the same size and surface, so nothing jumps.
 */
export function Espacios({
  actor,
  now,
  items,
  selectedId,
}: {
  actor: Actor;
  now: Date;
  items: { id: string; firstName: string; stage: Stage }[];
  selectedId: string | null;
}) {
  const child = items.find((c) => c.id === selectedId) ?? items[0];
  if (!child) return null;
  return (
    <section
      id="espacios"
      aria-labelledby="espacios-titulo"
      data-spaces={child.id}
      data-stage={STAGE_ATTR[child.stage]}
      className="flex scroll-mt-6 flex-col gap-6 pt-16 lg:gap-8 lg:pt-24"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <div className="flex flex-col gap-2">
          <h2
            id="espacios-titulo"
            className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48 lg:leading-none"
          >
            {items.length > 1 ? `Los espacios de ${child.firstName}` : "Sus espacios"}
          </h2>
          <p className="m-0 max-w-[52ch] text-muted">
            Cada espacio dice una cosa de {child.firstName}, con la fecha y el registro de donde
            sale.
          </p>
        </div>
        <ChildSwitch
          items={items}
          selectedId={child.id}
          hrefFor={(id) => `/?hijo=${id}#espacios`}
        />
      </div>
      <Suspense key={child.id} fallback={<PanelsSkeleton />}>
        <Panels actor={actor} now={now} child={child} />
      </Suspense>
    </section>
  );
}

async function Panels({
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
    <SpaceGrid label={`Espacios de ${child.firstName}`}>
      {panels.map((p) => (
        <li key={p.key} className="flex min-w-0 flex-col [&>a]:flex-1">
          <SpacePanel panel={p} />
        </li>
      ))}
    </SpaceGrid>
  );
}

export function PanelsSkeleton() {
  return (
    <ul
      className="m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2 lg:gap-3"
      aria-hidden="true"
    >
      {SPACE_KEYS.map((key) => (
        <li key={key}>
          <SpacePanelSkeleton surface={SPACE_SURFACE[key]} />
        </li>
      ))}
    </ul>
  );
}
