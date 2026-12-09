import type { ReactNode } from "react";

import { Eyebrow } from "./Eyebrow";

/**
 * The four states every screen needs (DESIGN_GUIDE §9), in the product voice: a mono
 * eyebrow, one serif sentence, one line of help, at most one action.
 */
function StateBlock({
  eyebrow,
  title,
  children,
  action,
  role,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <section role={role} className="flex flex-col gap-4 px-6 py-12">
      <Eyebrow as="h2">{eyebrow}</Eyebrow>
      <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
        {title}
      </p>
      {children ? <div className="text-muted">{children}</div> : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </section>
  );
}

/** Nothing here yet, and that is expected. */
export function EmptyState({
  title = "Todavía no hay nada aquí.",
  children,
  action,
}: {
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <StateBlock eyebrow="Por ahora" title={title} action={action}>
      {children ?? "Cuando su tutora envíe la primera ventana, la verá en esta página."}
    </StateBlock>
  );
}

/** Quiet loading: no spinner (nothing moves but the window). */
export function LoadingState({ label = "Cargando" }: { label?: string }) {
  return (
    <section role="status" aria-live="polite" className="flex flex-col gap-4 px-6 py-12">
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
  action,
}: {
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <StateBlock eyebrow="Algo falló" title={title} action={action} role="alert">
      {children ?? "Intente de nuevo en unos minutos. Si vuelve a pasar, escríbale a su tutora."}
    </StateBlock>
  );
}

/** The school has no data on this: say so and pass it to a person (rule 7). */
export function NoDataState({
  title = "No tenemos ese dato.",
  children,
  action,
}: {
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <StateBlock eyebrow="Sin dato" title={title} action={action}>
      {children ?? "Preferimos no suponerlo. Su tutora puede responderle en persona."}
    </StateBlock>
  );
}
