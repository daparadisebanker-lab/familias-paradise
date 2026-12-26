import type { ReactNode } from "react";

import { Eyebrow, Page, PageFooter, Record, TopBar } from "@/components/ui";
import { formatDayMonth, limaParts, type DateInput } from "@/lib/format";

/** "15 feb 2027" */
export function formatDate(input: DateInput): string {
  return `${formatDayMonth(input)} ${limaParts(input).year}`;
}

/** A section of the account letter: eyebrow, optional serif lead, then rows. */
export function Section({
  id,
  eyebrow,
  lead,
  children,
}: {
  id?: string;
  eyebrow: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-t` : undefined}
      className="flex scroll-mt-6 flex-col gap-4 pt-12"
    >
      <Eyebrow as="h2" className="scroll-mt-4">
        <span id={id ? `${id}-t` : undefined}>{eyebrow}</span>
      </Eyebrow>
      {lead ? (
        <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
          {lead}
        </p>
      ) : null}
      {children}
    </section>
  );
}

/** Divider on top, a label in small record type, content in sans. */
export function Row({
  label,
  children,
  aside,
}: {
  label: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 border-t border-line pt-3">
      <div className="flex items-baseline justify-between gap-4">
        <Record>{label}</Record>
        {aside ? <Record className="text-right">{aside}</Record> : null}
      </div>
      <div>{children}</div>
    </div>
  );
}

/** Confirmation after an action, announced politely. */
export function Notice({ children, tone = "ok" }: { children: ReactNode; tone?: "ok" | "alert" }) {
  return (
    <p
      role={tone === "alert" ? "alert" : "status"}
      className={
        tone === "alert"
          ? "m-0 rounded-block bg-alert-bg p-4 text-14 text-alert-ink"
          : "m-0 border-t border-line pt-3 text-14 text-ey-deep"
      }
    >
      {children}
    </p>
  );
}

export const field =
  "min-h-[48px] w-full rounded-block border border-edge bg-paper surface-well px-4 text-16 text-night focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * The account pages at every width: the page margins (24 · 32 · 48 px, up to 1200 px), the
 * bar back to Inicio, the content, and the record footer. Phone: one column as before.
 */
export function AccountScreen({
  right,
  left,
  home = "/",
  homeLabel,
  footer,
  children,
}: {
  right: string;
  /** The team's mark and home, when a staff member opens «Cuenta». */
  left?: ReactNode;
  home?: string;
  homeLabel?: string;
  footer?: { record?: ReactNode; note?: ReactNode };
  children: ReactNode;
}) {
  return (
    <Page>
      <TopBar home={home} homeLabel={homeLabel} left={left} right={right} className="px-0" />
      {children}
      {footer ? (
        <div className="[&>footer]:px-0">
          <PageFooter record={footer.record} note={footer.note} />
        </div>
      ) : null}
    </Page>
  );
}
