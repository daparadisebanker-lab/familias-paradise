import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "../ui/cn";

/**
 * How the school reaches the family, and how the family reaches the school: a night block
 * with one primary action (write to the tutor about this week's Momento) and the school's
 * WhatsApp and phone, 905 474 148. The numbers are the school's public ones (CLAUDE.md).
 */
export const SCHOOL_PHONE = "905 474 148";
export const SCHOOL_TEL = "tel:+51905474148";
export const SCHOOL_WHATSAPP = "https://wa.me/51905474148";

export function ReachBlock({
  eyebrow,
  title,
  children,
  action,
  bleed = true,
  className,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
  /** The one primary action: a link and its words. */
  action?: { href: string; label: string } | null;
  /** Under 600 px the block runs to the screen's edges (default); not inside a world's body. */
  bleed?: boolean;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="escribir"
      data-print="hide"
      className={cn(
        "flex flex-col gap-6 px-6 py-12 text-on-night tablet:rounded-panel tablet:px-8 lg:px-12",
        // In a world the night block is the world's (night-soft on the night world).
        bleed ? "-mx-6 bg-night tablet:mx-0" : "fp-reach rounded-panel",
        className,
      )}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 font-mono text-11 leading-[1.5] font-medium tracking-[0.1em] text-on-night-muted uppercase">
          <span aria-hidden="true" className="block h-px w-[20px] shrink-0 bg-current" />
          {eyebrow}
        </div>
        <h2
          id="escribir"
          className="m-0 max-w-[24ch] font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em] lg:text-38 lg:leading-[1.08]"
        >
          {title}
        </h2>
        {children ? <div className="m-0 max-w-[56ch] text-on-night-muted">{children}</div> : null}
      </div>
      <div className="flex flex-col gap-3 tablet:flex-row tablet:flex-wrap tablet:items-center">
        {action ? (
          <Link
            href={action.href}
            prefetch={false}
            className="inline-flex min-h-[56px] items-center justify-center rounded-pill bg-on-night px-8 text-16 font-semibold text-night no-underline transition-state hover:bg-on-night-muted active:scale-[0.98]"
          >
            {action.label}
          </Link>
        ) : null}
        <a
          href={SCHOOL_WHATSAPP}
          className="inline-flex min-h-[48px] items-center justify-center rounded-pill border border-on-night px-6 text-[15px] font-medium text-on-night no-underline transition-state hover:bg-night-soft"
        >
          WhatsApp del colegio · {SCHOOL_PHONE}
        </a>
        <a
          href={SCHOOL_TEL}
          className="inline-flex min-h-[44px] items-center px-2 text-[15px] font-medium text-on-night underline underline-offset-4"
        >
          Llamar al {SCHOOL_PHONE}
        </a>
      </div>
    </section>
  );
}
