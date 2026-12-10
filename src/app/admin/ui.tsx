import type { ReactNode } from "react";

import { cn, Eyebrow, Record as RecordText } from "@/components/ui";
import { formatDayMonth, formatTime, limaParts, type DateInput } from "@/lib/format";

/** Messages after an admin action (?ok=… / ?error=…), in plain Spanish. */
const OK: Record<string, string> = {
  verificado: "Vínculo verificado. El apoderado ya ve a su hijo.",
  rechazado: "Vínculo retirado. Quedó registrado con su motivo.",
  tutor: "Tutoría actualizada.",
  pronombre: "Guardado. Los textos a la familia lo usan desde ahora.",
  asignacion: "Asignación guardada.",
  asignacion_fin: "Asignación terminada.",
  personal: "Datos del personal guardados.",
  retiro: "Estudiante retirado. Sus vínculos terminaron y empezó el plazo de conservación.",
  semana: "Semana guardada.",
  anio: "Año escolar creado.",
  texto: "Versión guardada. Las familias la verán desde su fecha de vigencia.",
  solicitud: "Solicitud actualizada.",
  retencion: "Plazo de conservación guardado.",
  importado: "Importación aplicada.",
  descartado: "Simulación descartada. No se escribió nada.",
};
const ERROR: Record<string, string> = {
  link_not_pending: "Ese vínculo ya no está pendiente. Otra persona pudo revisarlo antes.",
  self_lockout: "No puede quitarse a sí misma el acceso de administración.",
  year_exists: "Ese año ya tiene semanas. No se crea dos veces.",
  not_monday: "La primera fecha debe ser un lunes.",
  times_order: "El envío debe ser después del cierre de la captura.",
  version_exists: "Esa versión ya existe. Use un número nuevo.",
  version_not_newer: "La versión debe ser mayor que la última publicada.",
  import_not_found: "No encontramos esa importación.",
  import_stale: "Los datos cambiaron desde la simulación. Vuelva a simular antes de aplicar.",
  import_blocked: "Hay errores o conflictos. Corríjalos en los archivos y vuelva a simular.",
  import_empty: "No llegó ningún archivo con datos.",
  csv: "No pudimos leer un archivo. Revise que sea CSV con la primera fila de títulos.",
  datos: "Revise los datos del formulario.",
  guardar: "No pudimos guardar el cambio. Intente de nuevo.",
};

export function Flash({ ok, error, detail }: { ok?: string; error?: string; detail?: string }) {
  if (ok && OK[ok])
    return (
      <p role="status" className="m-0 border-t border-line py-3 text-14 text-ey-deep">
        {OK[ok]}
      </p>
    );
  if (error)
    return (
      <p role="alert" className="m-0 rounded-sm bg-alert-bg p-4 text-14 text-alert-ink">
        {ERROR[error] ?? ERROR.guardar}
        {detail ? ` ${detail}` : ""}
      </p>
    );
  return null;
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Console page: mono eyebrow, then the page headline in serif like every other staff page. */
export function AdminPage({
  eyebrow,
  title,
  lead,
  aside,
  children,
}: {
  eyebrow: string;
  title: string;
  lead?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-col gap-8 px-6 pt-12 pb-16 lg:px-12">
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex max-w-[720px] flex-col gap-2">
          <Eyebrow as="p">{eyebrow}</Eyebrow>
          <h1 className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48">
            {title}
          </h1>
          {lead ? <p className="m-0 text-muted">{lead}</p> : null}
        </div>
        {aside}
      </header>
      {children}
    </main>
  );
}

/** A titled block of rows. */
export function Block({
  title,
  count,
  children,
  id,
}: {
  title: string;
  count?: number;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="flex flex-col" aria-label={title}>
      <h2 className="m-0 flex items-baseline gap-3 pb-3 text-16 font-semibold">
        {title}
        {count !== undefined ? <RecordText>{count}</RecordText> : null}
      </h2>
      {children}
    </section>
  );
}

/**
 * One row of a list: a top divider, a grid on desktop, stacked on the phone. Rows, never
 * cards (DESIGN_GUIDE §6).
 */
export function Line({
  children,
  cols = "md:grid-cols-[2fr_2fr_1fr_auto]",
  className,
}: {
  children: ReactNode;
  cols?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-2 border-t border-line py-4 md:items-center md:gap-4",
        cols,
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Column headings for a list of Lines; hidden on the phone where rows stack. */
export function Heads({ labels, cols }: { labels: string[]; cols: string }) {
  return (
    <div aria-hidden="true" className={cn("hidden gap-4 pb-2 md:grid", cols)}>
      {labels.map((l, i) => (
        <RecordText key={i}>{l}</RecordText>
      ))}
    </div>
  );
}

/** Inline mono record (a span, so it can sit inside labels and summaries). */
export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 border-t border-line py-4 text-muted">{children}</p>;
}

export const input =
  "min-h-[44px] w-full rounded-sm border border-night bg-paper px-3 text-16 text-night focus-visible:outline-2 focus-visible:outline-offset-2";
export const smallButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-sm border border-night px-4 text-[15px] font-medium text-night transition-colors hover:bg-paper";
export const darkButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-sm bg-night px-4 text-[15px] font-semibold text-on-night transition-colors hover:bg-night-soft";

/** "27 may 2027 · 4:00 p. m." in Lima time. */
export function stamp(at: DateInput): string {
  return `${formatDayMonth(at)} ${limaParts(at).year} · ${formatTime(at)}`;
}
export function day(at: DateInput): string {
  return `${formatDayMonth(at)} ${limaParts(at).year}`;
}
