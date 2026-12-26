import { cn } from "./cn";
import { WORDMARK_STACKED } from "./wordmark-stacked";

type Art = { readonly width: number; readonly height: number; readonly paths: readonly string[] };

export interface WordmarkProps {
  /** The artwork's height in px. Never below the guide's minimum (stacked 22, line 11). */
  height?: number;
  /** Inside a link or heading that already carries the name: hidden from assistive tech. */
  decorative?: boolean;
  className?: string;
}

/** The outlines, inline, in `currentColor`. Shared by both forms of the wordmark. */
export function WordmarkArt({
  art,
  form,
  label = "Familias Paradise",
  height,
  decorative = false,
  className,
}: WordmarkProps & { art: Art; form: string; label?: string; height: number }) {
  const width = Math.round((art.width / art.height) * height * 10) / 10;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${art.width} ${art.height}`}
      width={width}
      height={height}
      fill="currentColor"
      focusable="false"
      data-wordmark={form}
      className={cn("block shrink-0", className)}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    >
      {art.paths.map((d, line) => (
        <path key={line} d={d} />
      ))}
    </svg>
  );
}

/**
 * «Familias Paradise», the product's wordmark (DESIGN_GUIDE §2, Wordmark), stacked: the
 * top bar's form. Outlines from scripts/brand/wordmark.py, drawn inline in `currentColor`,
 * so it is night on ground and paper and cream on night (the capture screen) with no second
 * file, no request and no layout shift. The one-line form is `WordmarkLine`, in its own
 * module so the bar (and the error boundary, which ships to every page) carries one form.
 */
export function Wordmark({ height = 28, ...props }: WordmarkProps) {
  return <WordmarkArt art={WORDMARK_STACKED} form="stacked" height={height} {...props} />;
}
