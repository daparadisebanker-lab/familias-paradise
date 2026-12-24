import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { Eyebrow } from "@/components/ui/Eyebrow";
import { cn } from "@/components/ui/cn";

import "./vivo.css";

/**
 * The «vivo» kit's small pieces (DESIGN_GUIDE §15). Server components. Every number they
 * draw is a whole count the page already read under the person's own access; none is a
 * score, a percentage or a comparison of children.
 */

/** 2. The oversized greeting and one status line («Buenos días, / Rosa.»). */
export function Greeting({
  eyebrow,
  hello,
  name,
  status,
  className,
}: {
  eyebrow?: ReactNode;
  /** «Buenos días». */
  hello: string;
  /** The person's first name, or nothing. */
  name?: string | null;
  /** One line that says what is new, from records. */
  status?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("fp-v-greet", className)} data-greeting>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <h1 className="fp-v-greet-title">
        {name ? (
          <>
            <span>{hello},</span> <span>{name}.</span>
          </>
        ) : (
          <span>{hello}.</span>
        )}
      </h1>
      {status ? (
        <p className="fp-v-status" data-greeting-status>
          {status}
        </p>
      ) : null}
    </header>
  );
}

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"];

/** 3. A day as a giant numeral (the date the app produced), with what happens on it. */
export function BigDay({
  date,
  spoken,
  children,
  className,
}: {
  /** A Lima day, "YYYY-MM-DD". */
  date: string;
  /** The whole date, for screen readers («viernes 28 de mayo»). */
  spoken: string;
  children?: ReactNode;
  className?: string;
}) {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (
    <div className={cn("fp-v-day", className)} data-big-day={date}>
      <p className="fp-v-day-num m-0">
        <time dateTime={date}>
          <span aria-hidden="true">{String(d).padStart(2, "0")}</span>
          <small aria-hidden="true">
            <span>{WEEKDAYS[weekday]}</span>
            <span>{MONTHS[m - 1]}</span>
          </small>
          <span className="sr-only">{spoken}</span>
        </time>
      </p>
      {children ? <div className="fp-v-day-body">{children}</div> : null}
    </div>
  );
}

/** A pill: a state, a time, a count (mono, uppercase). */
export function Pill({
  children,
  tone = "night",
  className,
}: {
  children: ReactNode;
  tone?: "night" | "soft" | "paper";
  className?: string;
}) {
  return (
    <span className={cn("fp-v-pill", className)} data-tone={tone === "night" ? undefined : tone}>
      {children}
    </span>
  );
}

/** 7. A message card: a tinted ground, who speaks, one sentence, one action. */
export function MessageCard({
  from,
  children,
  action,
  tone = "stage",
  className,
  ...rest
}: {
  from: ReactNode;
  children: ReactNode;
  action?: { href: string; label: string };
  tone?: "stage" | "night" | "paper";
  className?: string;
} & { [k: `data-${string}`]: string | undefined }) {
  return (
    <section
      className={cn("fp-v-message", className)}
      data-tone={tone === "stage" ? undefined : tone}
      {...rest}
    >
      <Eyebrow tone={tone === "night" ? "on-night" : "inherit"}>{from}</Eyebrow>
      <p className="fp-v-message-text">{children}</p>
      {action ? (
        <Link href={action.href} prefetch={false} className="fp-v-action">
          {action.label}
          <ArrowMark />
        </Link>
      ) : null}
    </section>
  );
}

/** 10. The segmented pill switch: one current entry, the rest one tap away. */
export function PillSwitch({
  label,
  items,
  className,
}: {
  label: string;
  items: { href: string; label: ReactNode; current?: boolean; mark?: ReactNode }[];
  className?: string;
}) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="fp-v-switch">
        {items.map((it) => (
          <li key={it.href} className="flex">
            <Link
              href={it.href}
              prefetch={false}
              aria-current={it.current ? "page" : undefined}
              data-switch-item
            >
              {it.mark}
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The arrow of a card that opens: north-east, in a circle (decorative). */
export function ArrowCircle({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("fp-v-arrow", className)}>
      <ArrowMark diagonal />
    </span>
  );
}

function ArrowMark({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width={20} height={20} aria-hidden="true" focusable="false">
      {diagonal ? (
        <path d="M6 14 14 6M7 6h7v7" fill="none" stroke="currentColor" strokeWidth={1.75} />
      ) : (
        <path d="M4 10h12M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth={1.75} />
      )}
    </svg>
  );
}

/**
 * 11. The meter of a work card: n of N in segments (one per unit up to 40, then grouped),
 * the count in words beside it. The work of a week, never a child's level.
 */
export function Meter({
  done,
  of,
  label,
  className,
}: {
  done: number;
  of: number;
  label: string;
  className?: string;
}) {
  const total = Math.max(of, 1);
  const cells = Math.min(total, 40);
  const on = Math.round((Math.min(done, total) / total) * cells);
  return (
    <div className={cn("fp-v-meter", className)} data-meter={`${done}/${of}`}>
      <span className="fp-v-meter-words">
        <b>{done}</b> de {of} {label}
      </span>
      <span
        aria-hidden="true"
        className="fp-v-meter-bar"
        style={{ "--of": cells } as CSSProperties}
      >
        {Array.from({ length: cells }, (_, j) => (
          <span key={j} data-on={j < on ? "" : undefined} style={{ "--j": j } as CSSProperties} />
        ))}
      </span>
    </div>
  );
}

/** «Renata C.» → «RC», «Prof. Lucía M.» → «LM». Never a photo: fictional students are shown by their initials. */
export function initialsOf(name: string): string {
  const parts = name
    .replace(/^(Prof|Ps|Miss)\.?\s+/, "")
    .replace(/\./g, "")
    .split(/\s+/)
    .filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** 15. Initials in a circle on the stage tint. */
export function Initials({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("fp-v-initials", className)} title={name}>
      {initialsOf(name)}
    </span>
  );
}

/** 15. Overlapping initials and «+n»; the names themselves are said in the card's line. */
export function InitialsCluster({
  names,
  max = 4,
  className,
}: {
  names: readonly string[];
  max?: number;
  className?: string;
}) {
  const shown = names.slice(0, max);
  const more = names.length - shown.length;
  return (
    <span aria-hidden="true" className={cn("fp-v-cluster", className)} data-cluster>
      {shown.map((n) => (
        <Initials key={n} name={n} />
      ))}
      {more > 0 ? <span className="fp-v-initials fp-v-more">+{more}</span> : null}
    </span>
  );
}

/** 14. A list row that opens into its detail: initials, a name, a mono line, a pill. */
export function ListRow({
  href,
  name,
  meta,
  pill,
  action,
  open = false,
}: {
  /** Where the row opens; without it the row holds its own action instead (`action`). */
  href?: string;
  name: string;
  meta?: ReactNode;
  pill?: ReactNode;
  /** A control that opens the row's detail in place (a form), instead of a link. */
  action?: ReactNode;
  open?: boolean;
}) {
  return (
    <li
      className="fp-v-row"
      data-open={open ? "" : undefined}
      data-action={action ? "" : undefined}
      data-list-row
    >
      <Initials name={name} />
      <span className="flex min-w-0 flex-col">
        {href ? (
          <Link href={href} prefetch={false} aria-current={open ? "page" : undefined}>
            {name}
          </Link>
        ) : (
          <span className="fp-v-row-name">{name}</span>
        )}
        {meta ? <span className="fp-v-row-meta">{meta}</span> : null}
      </span>
      {action ? (
        <div className="fp-v-row-action">{action}</div>
      ) : (
        (pill ?? (href ? <ArrowCircle className="size-8" /> : null))
      )}
    </li>
  );
}
