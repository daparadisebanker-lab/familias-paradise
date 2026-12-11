import Link from "next/link";
import type { ReactNode } from "react";

import { tieShortWords } from "@/lib/format";

import { Record } from "./Eyebrow";
import { cn } from "./cn";
import { Wordmark } from "./Wordmark";

/**
 * "Saltar al contenido": the first stop on screens with a navigation bar (WCAG 2.4.1).
 * Hidden until it has keyboard focus; the target is the element with id="contenido".
 */
export function SkipLink() {
  return (
    <a
      href="#contenido"
      className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:left-2 focus-visible:z-10 focus-visible:flex focus-visible:min-h-[44px] focus-visible:items-center focus-visible:rounded-pill focus-visible:bg-night focus-visible:px-4 focus-visible:text-14 focus-visible:font-semibold focus-visible:text-on-night"
    >
      Saltar al contenido
    </a>
  );
}

/**
 * The school's imagotype (public/brand, 4.8 KB gzipped), 40 px high. Only on the doors into
 * the product (/entrar, /e/[token], not found). Every other bar shows the «Familias
 * Paradise» wordmark (inline outlines, a fraction of the imagotype's weight).
 */
export function Imagotype() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a static SVG, no optimiser needed
    <img
      src="/brand/paradise-imagotipo.svg"
      alt="Paradise International College"
      width={99}
      height={40}
      // Lazy on purpose: the root not-found tree travels with every page, and React would
      // otherwise preload this image on the family window too (4.8 KB off its budget).
      loading="lazy"
      decoding="async"
      className="block h-[40px] w-auto"
    />
  );
}

/**
 * The bar's left: the «Familias Paradise» wordmark, then the staff area's name after a
 * middle dot when there is one («Familias Paradise · Docentes»). Name for assistive
 * technology: «Familias Paradise» (the area's text follows it).
 */
function BarMark({ area, decorative }: { area?: string; decorative?: boolean }) {
  return (
    <span className="flex items-baseline gap-3">
      <Wordmark decorative={decorative} />
      {area ? (
        <span className="text-16 leading-none font-semibold tracking-[-0.01em]">
          <span aria-hidden="true">· </span>
          {area}
        </span>
      ) : null}
    </span>
  );
}

/** 56 px bar: the wordmark left, the week in mono right. */
export function TopBar({
  right,
  left,
  area,
  home,
  className,
}: {
  right?: ReactNode;
  /** Replaces the wordmark (the doors show the school's imagotype instead). */
  left?: ReactNode;
  /** Staff area shown after the wordmark («Docentes», «Dirección»). */
  area?: string;
  /** When set, the wordmark links back to this home (the family area's Inicio). */
  home?: string;
  className?: string;
}) {
  // `cn` joins classes without merging them, so a caller's own horizontal padding (`px-0`
  // inside a `Page`, which already has the margins) replaces the default instead of competing.
  const ownPadding = /(?:^|\s)p[xlrse]?-/.test(className ?? "");
  return (
    <header
      className={cn(
        "flex h-[56px] items-center justify-between gap-4",
        !ownPadding && "px-6",
        className,
      )}
    >
      {home ? (
        <Link
          href={home}
          prefetch={false}
          aria-label="Familias Paradise · Inicio"
          className="flex min-h-[44px] items-center no-underline"
        >
          {left ?? <BarMark area={area} decorative />}
        </Link>
      ) : (
        <div className="flex min-w-0 items-center">{left ?? <BarMark area={area} />}</div>
      )}
      {right ? (
        <div className="font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase">
          {right}
        </div>
      ) : null}
    </header>
  );
}

/** Mono footer: when the next one arrives, who can see this page. */
export function PageFooter({ record, note }: { record?: ReactNode; note?: ReactNode }) {
  return (
    <footer className="mt-auto flex flex-col gap-2 px-6 pt-12 pb-8">
      {record ? <Record className="border-t border-line pt-4">{record}</Record> : null}
      {note ? (
        <div className="text-14 text-muted">
          {typeof note === "string" ? tieShortWords(note) : note}
        </div>
      ) : null}
    </footer>
  );
}

/**
 * The family column: 390 px design, holds from 320 px, a centred 560 px column on desktop.
 * `stage` sets data-stage so every stage token below resolves to the child's colour.
 */
export function FamilyScreen({
  stage,
  children,
}: {
  stage?: "early-years" | "global-primary" | "global-secondary";
  children: ReactNode;
}) {
  return (
    <div
      data-stage={stage}
      className="mx-auto flex min-h-dvh w-full max-w-(--container-column) flex-col bg-ground text-night"
    >
      {children}
    </div>
  );
}
