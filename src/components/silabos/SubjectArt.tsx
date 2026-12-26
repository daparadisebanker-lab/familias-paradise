import { cn } from "@/components/ui/cn";

/**
 * Each course's own mark and pattern (SIEWEB_REGISTER SW-08): one small construction per
 * area, drawn on the same 24-unit cell as the stage icons, that says how the course works.
 * Alone it is the course's icon; repeated, the pattern of its cover. Line only, in
 * currentColor: the stage keeps the colour. Decorative; the course's name says the rest.
 */
type Motif = (i: number, j: number) => string;

const circle = (r: number, cx = 12, cy = 12) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const pick =
  (...paths: string[]): Motif =>
  (i, j) =>
    paths[(i + 2 * j) % paths.length]!;

const MOTIF: Record<string, Motif> = {
  // Matemática: join, enclose, halve.
  mat: pick(
    "M12 4V20M4 12H20",
    "M5 5H19V19H5ZM5 19L19 5",
    "M5 5H19V19H5Z",
    "M5 12H19M12 6V6.1M12 18V18.1",
  ),
  // Comunicación: lines of a text, never two alike.
  com: pick("M4 7H20M4 12H16M4 17H11", "M4 7H12M4 12H20M4 17H17", "M4 7H18M4 12H9M4 17H20"),
  // Plan Lector: a page with its corner turned.
  lec: pick("M6 4H14L19 9V20H6ZM14 4V9H19", "M5 20V9L10 4H18V20ZM10 4V9H5"),
  // Inglés: two languages that overlap.
  ing: pick("M4 4H15V15H4ZM9 9H20V20H9Z", "M9 4H20V15H9ZM4 9H15V20H4Z"),
  // Ciencia: what one sees at each distance.
  cie: pick(circle(8) + circle(3.5), circle(5), circle(8) + circle(5.5) + circle(2)),
  // Personal Social: the houses of a street.
  per: pick("M4 20V11L12 5L20 11V20Z", "M4 20V11L12 5L20 11V20ZM10 20V14H14V20"),
  // Perspectivas globales: the meridians.
  glo: pick(
    circle(8) + "M4 12H20M12 4C7.5 8.5 7.5 15.5 12 20M12 4C16.5 8.5 16.5 15.5 12 20",
    circle(8),
  ),
  // Arte y movimiento: quarter turns.
  art: pick(
    "M4 20A16 16 0 0 1 20 4M10 20A10 10 0 0 1 20 10",
    "M4 4A16 16 0 0 0 20 20M4 10A10 10 0 0 0 14 20",
    "M20 20A16 16 0 0 0 4 4",
  ),
  // Tutoría: knots on one thread.
  tut: pick("M12 2V8M12 16V22M8 8H16V16H8Z", "M2 12H8M16 12H22M8 8H16V16H8Z"),
  // Ciencias Sociales: the layers of a place.
  soc: pick(
    "M3 8Q7.5 4 12 8T21 8M3 14Q7.5 10 12 14T21 14M3 20Q7.5 16 12 20T21 20",
    "M3 8Q7.5 12 12 8T21 8M3 14Q7.5 18 12 14T21 14",
  ),
};
const motifOf = (key: string): Motif => MOTIF[key] ?? MOTIF.com!;

export function SubjectIcon({ area, size = 32 }: { area: string; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="square"
      aria-hidden="true"
      focusable="false"
      data-subject-icon={area}
      className="block shrink-0"
    >
      <path d={motifOf(area)(0, 0)} />
    </svg>
  );
}

const COLS = 14;
const ROWS = 6;

export function SubjectPattern({ area, className }: { area: string; className?: string }) {
  const motif = motifOf(area);
  return (
    <svg
      viewBox={`0 0 ${COLS * 24} ${ROWS * 24}`}
      preserveAspectRatio="xMaxYMin slice"
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="square"
      aria-hidden="true"
      focusable="false"
      data-print="hide"
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
    >
      {Array.from({ length: COLS * ROWS }, (_, n) => {
        const i = n % COLS;
        const j = Math.floor(n / COLS);
        return <path key={n} transform={`translate(${i * 24} ${j * 24})`} d={motif(i, j)} />;
      })}
    </svg>
  );
}
