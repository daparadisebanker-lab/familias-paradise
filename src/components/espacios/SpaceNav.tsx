import Link from "next/link";

import { StageIcon } from "@/components/stage/icons/StageIcon";
import { LEAVE_WORLD } from "@/components/stage/transitions";
import { STAGE_ATTR, type Stage } from "@/lib/domain/enums";
import { SPACE_KEYS, spaceHref, spaceName, type SpaceKey } from "@/lib/family/spaces/types";

import { cn } from "../ui/cn";

/**
 * The child switch: with two or three children, the spaces follow the child chosen here.
 * Segmented links (44 px each), the child's stage as a small square beside the name (shape
 * and name carry it, the colour is a background), `aria-current` on the chosen one. Hidden
 * with one child: there is nothing to choose.
 */
export function ChildSwitch({
  items,
  selectedId,
  hrefFor,
  label = "Ver los espacios de",
  tone = "muted",
  className,
}: {
  items: { id: string; firstName: string; stage: Stage }[];
  selectedId: string;
  hrefFor: (id: string) => string;
  label?: string;
  /** The label's ink: muted on ground, inherit on the stage tint (muted fails AA there). */
  tone?: "muted" | "inherit";
  className?: string;
}) {
  if (items.length < 2) return null;
  return (
    <nav aria-label={label} data-child-switch className={cn("flex flex-col gap-2", className)}>
      <span
        className={cn(
          "font-mono text-11 leading-[1.5] font-medium tracking-[0.1em] uppercase",
          tone === "muted" && "text-muted",
        )}
      >
        {label}
      </span>
      {/* The «vivo» segmented switch (component 10): one track, the current child in night. */}
      <ul className="m-0 inline-flex max-w-full list-none flex-wrap gap-1 self-start rounded-panel border border-line bg-paper p-1">
        {items.map((c) => {
          const on = c.id === selectedId;
          return (
            <li key={c.id} data-stage={STAGE_ATTR[c.stage]}>
              <Link
                href={hrefFor(c.id)}
                prefetch={false}
                scroll={false}
                aria-current={on ? "true" : undefined}
                data-child={c.id}
                className={cn(
                  "flex min-h-[44px] items-center gap-2 rounded-pill px-4 text-16 font-medium no-underline transition-state",
                  on
                    ? "bg-night text-on-night"
                    : "bg-transparent text-night hover:bg-ground active:bg-line",
                )}
              >
                <span
                  aria-hidden="true"
                  className="block size-3 shrink-0 rounded-mark border border-stage-deep bg-stage"
                />
                {c.firstName}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The spaces nav at the foot of every space page: the eight spaces of this child, one tap
 * each, the current one marked (`aria-current="page"`). Each space carries its icon in the
 * child's stage inflection. On the host (the pages that cover the whole family) the tiles
 * are paper and night; inside the child's world (`world`) they are the world's own tiles
 * (`fp-navtile`: its surface and ink, the current one inverted) and the way back leads to the
 * world. Two columns on a phone, four from 1024 px. Never «herramientas».
 */
export function SpacesNav({
  child,
  current,
  world = false,
  className,
}: {
  child: { id: string; firstName: string; stage: Stage };
  current: SpaceKey | "hilo" | null;
  /** Inside the child's stage world (the world's tiles and colours). */
  world?: boolean;
  className?: string;
}) {
  return (
    <nav
      aria-labelledby="otros-espacios"
      data-spaces-nav
      className={cn(
        "flex flex-col gap-4 pt-8",
        world ? "fp-spaces-nav" : "border-t border-line",
        className,
      )}
    >
      <h2
        id="otros-espacios"
        className={cn(
          "m-0 flex items-center gap-2 font-mono text-11 leading-[1.5] font-medium tracking-[0.1em] uppercase",
          world ? "fp-muted" : "text-muted",
        )}
      >
        <span aria-hidden="true" className="block h-px w-[20px] shrink-0 bg-current" />
        Espacios de {child.firstName}
      </h2>
      <ul
        className={cn(
          "m-0 grid list-none grid-cols-2 p-0 lg:grid-cols-4",
          world ? "gap-(--world-nav-gap)" : "gap-1",
        )}
      >
        {SPACE_KEYS.map((key) => {
          const on = key === current;
          return (
            <li key={key} className="flex min-w-0">
              <Link
                href={spaceHref(key, child.id, child.stage)}
                prefetch={false}
                aria-current={on ? "page" : undefined}
                data-space-link={key}
                className={cn(
                  "flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-pill px-3 py-2 text-14 leading-[1.3] font-medium no-underline transition-state",
                  world
                    ? "fp-navtile"
                    : on
                      ? "bg-night text-on-night"
                      : "bg-paper text-night hover:bg-line active:bg-line",
                )}
              >
                <StageIcon name={key} stage={child.stage} size={20} className="shrink-0" />
                <span className="min-w-0">{spaceName(key, child.stage)}</span>
              </Link>
            </li>
          );
        })}
        <li className="col-span-2 lg:col-span-4">
          <Link
            href={world && current !== null ? `/espacios/${child.id}` : "/"}
            prefetch={false}
            transitionTypes={world && current === null ? LEAVE_WORLD : undefined}
            className={cn(
              "flex min-h-[44px] items-center px-3 text-14 font-medium underline underline-offset-4 transition-state",
              !world && "hover:text-stage-deep",
            )}
          >
            {world && current !== null
              ? `Volver a los espacios de ${child.firstName}`
              : "Volver a Inicio"}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
