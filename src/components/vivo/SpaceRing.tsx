import Link from "next/link";
import type { CSSProperties } from "react";

import { StageIcon } from "@/components/stage/icons/StageIcon";
import type { Stage } from "@/lib/domain/enums";
import type { SpaceKey, SpaceStateKind } from "@/lib/family/spaces/types";

import "./vivo.css";

export interface RingSpace {
  key: SpaceKey;
  name: string;
  href: string;
  state: { kind: SpaceStateKind; label: string };
}

/** Arc radius in the 200-unit box, and each world's arc length (degrees) and band. */
const R = 58;
const SPAN: Record<Stage, number> = { early_years: 22, global_primary: 34, global_secondary: 34 };

function point(deg: number): [number, number] {
  const r = (deg * Math.PI) / 180;
  return [+(Math.cos(r) * R).toFixed(2), +(Math.sin(r) * R).toFixed(2)];
}
function arc(from: number, to: number): string {
  const [x0, y0] = point(from);
  const [x1, y1] = point(to);
  return `M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}`;
}

/**
 * The ring of a child's eight spaces (DESIGN_GUIDE §15, component 6; the health ring of the
 * references without its score). One segment per space, clockwise from the top in the
 * spaces' own order, each with its stage icon on a bubble that is the link. A segment's
 * shape says the space's state, as the panels do: filled (nuevo), half (en curso), calm
 * (al día), outlined heavy (pendiente: something the family owes), dotted (por venir),
 * dashed (sin registros). The centre holds the child's name, never a number: the ring
 * counts nothing and rates nothing. Screen readers get the list of links with each state.
 * Server component; the world (StageScope) sets the stage tokens and the inflection.
 */
export function SpaceRing({
  name,
  stage,
  spaces,
  className,
}: {
  name: string;
  stage: Stage;
  spaces: readonly RingSpace[];
  className?: string;
}) {
  const span = SPAN[stage];
  const step = 360 / Math.max(spaces.length, 1);
  return (
    <nav aria-label={`Los espacios de ${name}`} className={className} data-space-ring>
      <div className="fp-v-ring">
        <svg viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">
          {spaces.map((s, i) => {
            const c = -90 + i * step;
            const d = arc(c - span / 2, c + span / 2);
            return (
              <g key={s.key} data-k={s.state.kind} style={{ "--i": i } as CSSProperties}>
                <path className="edge" d={d} pathLength={1} />
                <path className="fill" d={d} pathLength={1} />
                {s.state.kind === "en_curso" ? (
                  <path className="half" d={arc(c - span / 2, c)} pathLength={1} />
                ) : null}
              </g>
            );
          })}
        </svg>
        <p className="fp-v-ring-centre m-0" aria-hidden="true">
          <b>{name}</b>
          <span>{spaces.length === 8 ? "Ocho espacios" : `${spaces.length} espacios`}</span>
        </p>
        <ol>
          {spaces.map((s, i) => (
            <li key={s.key}>
              <Link
                href={s.href}
                prefetch={false}
                className="fp-v-ring-dot"
                data-ring-space={s.key}
                style={{ "--a": `${-90 + i * step}deg`, "--i": i } as CSSProperties}
              >
                <StageIcon name={s.key} stage={stage} size={20} />
                <span className="sr-only">
                  {s.name}: {s.state.label}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}
