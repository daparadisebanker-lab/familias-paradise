import type { ReactNode } from "react";

import { tieShortWords } from "@/lib/format";

import { Eyebrow } from "./Eyebrow";
import { cn } from "./cn";

interface StateProps {
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  /** The state is the whole page: its sentence is the page's h1 (WCAG 1.3.1, 2.4.6). */
  page?: boolean;
  /** On the night theme (teacher capture): eyebrow and help in on-night-muted. */
  tone?: "ground" | "night";
}

/**
 * The four states every screen needs (DESIGN_GUIDE §9), in the product voice: a record
 * eyebrow, one serif sentence, one line of help, at most one action.
 */
function StateBlock({
  eyebrow,
  title,
  children,
  action,
  role,
  page = false,
  tone = "ground",
}: Omit<StateProps, "title"> & {
  eyebrow: string;
  title: string;
  role?: "status" | "alert";
}) {
  const Title = page ? "h1" : "p";
  return (
    <section role={role} className="flex flex-col gap-4 px-6 py-12">
      <Eyebrow as={page ? "div" : "h2"} tone={tone === "night" ? "on-night" : "muted"}>
        {eyebrow}
      </Eyebrow>
      <Title className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
        {tieShortWords(title)}
      </Title>
      {children ? (
        <div className={tone === "night" ? "text-on-night-muted" : "text-muted"}>
          {typeof children === "string" ? tieShortWords(children) : children}
        </div>
      ) : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </section>
  );
}

/** Nothing here yet, and that is expected. */
export function EmptyState({ title = "Todavía no hay nada aquí.", children, ...rest }: StateProps) {
  return (
    <StateBlock eyebrow="Por ahora" title={title} {...rest}>
      {children ?? "Cuando su tutora envíe el primer Momento, lo verá en esta página."}
    </StateBlock>
  );
}

/**
 * Quiet loading: no spinner (nothing moves but the window). Invisible for the first 400 ms,
 * then a 150 ms fade (globals.css .fp-delayed), so a fast load never flashes a placeholder.
 */
export function LoadingState({
  label = "Cargando",
  className,
}: {
  label?: string;
  /**
   * Horizontal padding of the page it stands in for (default 24 px). Inside a `Page`, which
   * already has its margins, pass `px-0`; in a staff area, `STAFF_GUTTER`. The skeleton then
   * starts at the same left edge as the screen that replaces it, so nothing jumps.
   */
  className?: string;
}) {
  const ownPadding = /(?:^|\s)p[xlrse]?-/.test(className ?? "");
  return (
    <section
      role="status"
      aria-live="polite"
      className={cn("fp-delayed flex flex-col gap-4 py-12", !ownPadding && "px-6", className)}
    >
      <Eyebrow>{label}</Eyebrow>
      <div aria-hidden="true" className="h-[30px] w-3/4 bg-paper" />
      <div aria-hidden="true" className="h-[30px] w-1/2 bg-paper" />
      <span className="sr-only">Un momento, por favor.</span>
    </section>
  );
}

/** Something failed. Say so plainly and offer one way forward. */
export function ErrorState({
  title = "No pudimos abrir esta página.",
  children,
  ...rest
}: StateProps) {
  return (
    <StateBlock eyebrow="Algo falló" title={title} role="alert" {...rest}>
      {children ?? "Intente de nuevo en unos minutos. Si vuelve a pasar, escríbale a su tutora."}
    </StateBlock>
  );
}

/** The school has no data on this: say so and pass it to a person (rule 7). */
export function NoDataState({ title = "No tenemos ese dato.", children, ...rest }: StateProps) {
  return (
    <StateBlock eyebrow="Sin dato" title={title} {...rest}>
      {children ?? "Preferimos no suponerlo. Su tutora puede responderle en persona."}
    </StateBlock>
  );
}
