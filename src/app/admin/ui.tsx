import type { ReactNode } from "react";

import { StageIcon, type StageIconName } from "@/components/stage";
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
  restriccion_si: "Restricción confirmada. Los pedidos se revisan con ella.",
  restriccion_no: "Declaración rechazada. La familia ve el motivo.",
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
  honest_restriction_not_pending: "Esa declaración ya fue revisada.",
  honest_reason_required: "Escriba el motivo: la familia lo lee.",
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
      <p role="alert" className="m-0 rounded-block bg-alert-bg p-4 text-14 text-alert-ink">
        {ERROR[error] ?? ERROR.guardar}
        {detail ? ` ${detail}` : ""}
      </p>
    );
  return null;
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Console page: the staff header system (DESIGN_GUIDE «Portal docente»): the area's host icon
 * beside the mono eyebrow, then the page headline in serif like every other staff page.
 */
export function AdminPage({
  icon,
  eyebrow,
  title,
  lead,
  aside,
  children,
}: {
  /** The page's icon in the host inflection: the same one its navigation item carries. */
  icon?: StageIconName;
  eyebrow: string;
  title: string;
  lead?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-col gap-8 px-6 pt-8 pb-16 lg:px-12 lg:pt-12">
      <header
        data-staff-head
        className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between"
      >
        <div className="flex max-w-[720px] flex-col gap-2">
          <div className="flex items-center gap-3">
            {icon ? <StageIcon name={icon} stage="host" size={24} /> : null}
            <Eyebrow as="p">{eyebrow}</Eyebrow>
          </div>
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

/** Where a list stops stacking and becomes a grid of columns: 768 px (default) or 1024 px. */
export type RowsFrom = "md" | "lg";
// Cells hang from the top of the row: a tall cell (a form, two guardians) never leaves the
// short ones floating mid-row.
const ROW_GRID: Record<RowsFrom, string> = {
  md: "md:items-start md:gap-4",
  lg: "tablet:gap-x-6 lg:items-start lg:gap-4",
};
const HEADS: Record<RowsFrom, string> = { md: "hidden md:grid", lg: "hidden lg:grid" };
const LABEL: Record<RowsFrom, string> = { md: "md:sr-only", lg: "lg:sr-only" };

/**
 * One row of a list: a top divider, a grid on desktop, stacked on the phone. Rows, never
 * cards (DESIGN_GUIDE §6). `cols` carries its own breakpoint prefix (`md:` or, with
 * `from="lg"`, `tablet:` for a two-column tablet layout and `lg:` for the full grid).
 */
export function Line({
  children,
  cols = "md:grid-cols-[2fr_2fr_1fr_auto]",
  from = "md",
  className,
}: {
  children: ReactNode;
  cols?: string;
  from?: RowsFrom;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-2 border-t border-line py-4",
        ROW_GRID[from],
        cols,
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Column headings for a list of Lines; hidden where the rows stack. */
export function Heads({
  labels,
  cols,
  from = "md",
}: {
  labels: string[];
  cols: string;
  from?: RowsFrom;
}) {
  return (
    <div aria-hidden="true" className={cn("gap-4 pb-2", HEADS[from], cols)}>
      {labels.map((l, i) => (
        <RecordText key={i}>{l}</RecordText>
      ))}
    </div>
  );
}

/**
 * The column's name inside a stacked row (a labelled block on the phone), read by screen
 * readers only once the column headings are shown.
 */
export function CellLabel({ children, from = "md" }: { children: ReactNode; from?: RowsFrom }) {
  return (
    <span
      className={cn(
        "block font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase",
        LABEL[from],
      )}
    >
      {children}
    </span>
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
  "min-h-[44px] w-full rounded-block border border-night bg-paper px-3 text-16 text-night focus-visible:outline-2 focus-visible:outline-offset-2";
export const smallButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-pill border border-night px-4 text-[15px] font-medium text-night transition-colors hover:bg-paper";
export const darkButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-pill bg-night px-4 text-[15px] font-semibold text-on-night transition-colors hover:bg-night-soft";

/** "27 may 2027 · 4:00 p. m." in Lima time. */
export function stamp(at: DateInput): string {
  return `${formatDayMonth(at)} ${limaParts(at).year} · ${formatTime(at)}`;
}
export function day(at: DateInput): string {
  return `${formatDayMonth(at)} ${limaParts(at).year}`;
}
