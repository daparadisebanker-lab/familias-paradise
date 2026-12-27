import Link from "next/link";
import type { ReactNode } from "react";

import { BackArrow, Eyebrow, Page, cn } from "@/components/ui";
import { STAGE_ATTR, type Stage } from "@/lib/domain/enums";
import type { MenuProduct } from "@/lib/honest/family";
import { allergenList } from "@/lib/honest/rules";

import type { Choice } from "./[studentId]/[dia]/OrderForm";

/** A dish as a family's form shows it: what it carries and why it may be closed to the child. */
export function choiceOf(p: MenuProduct, avoid: readonly string[]): Choice {
  const hit = p.allergens.filter((a) => avoid.includes(a));
  return {
    id: p.id,
    kind: p.kind,
    name: p.name,
    description: p.description,
    // A dish of one ingredient by the same name needs no list.
    ingredients: p.ingredients.join() === p.name ? "" : p.ingredients.join(", "),
    blocked: p.soldOut
      ? "Agotado"
      : hit.length > 0
        ? `Contiene ${allergenList(hit).toLowerCase()}`
        : null,
    contains: allergenList(p.allergens).toLowerCase(),
  };
}

/** The frame of every lunch page: a way back, the mono line and the headline. */
export function LunchPage({
  stage,
  back,
  eyebrow,
  title,
  lead,
  children,
}: {
  stage?: Stage;
  back: { href: string; label: string };
  eyebrow: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Page stage={stage ? STAGE_ATTR[stage] : undefined} width="column">
      <header data-print="hide" className="flex h-[56px] items-center">
        <Link
          href={back.href}
          prefetch={false}
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline transition-state hover:text-stage-deep active:text-stage-deep"
        >
          <BackArrow />
          {back.label}
        </Link>
      </header>
      <main className="flex flex-1 flex-col gap-12 pt-6 pb-16" data-lunch>
        <div className="flex flex-col gap-3">
          <Eyebrow as="p">{eyebrow}</Eyebrow>
          <h1 className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
            {title}
          </h1>
          {lead ? <div className="text-muted">{lead}</div> : null}
        </div>
        {children}
      </main>
    </Page>
  );
}

export function Section({
  id,
  title,
  children,
  className,
}: {
  id?: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-label={title} className={cn("flex scroll-mt-6 flex-col", className)}>
      <h2 className="m-0 pb-3 text-20 font-semibold">{title}</h2>
      {children}
    </section>
  );
}
