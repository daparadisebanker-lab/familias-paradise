import { cn } from "./cn";

export type Variant = "primary" | "secondary" | "text";

// Primary 56 px night; secondary 48 px with a 1 px night border; text link underlined.
// DESIGN_GUIDE §3 sets secondary and text labels at 15 px, the one size off the type scale.
// Pressed: the surface changes and the control gives a little (scale .98), 150 ms; a
// disabled control does not respond. Hover stays behind (hover:hover) as Tailwind v4 does.
const press = "transition-state not-disabled:active:scale-[.98]";
const styles: Record<Variant, string> = {
  primary: `flex min-h-[56px] w-full items-center justify-center rounded-pill bg-night px-8 text-center text-16 leading-none font-semibold text-on-night no-underline hover:bg-night-soft active:bg-night-soft disabled:opacity-60 ${press}`,
  secondary: `flex min-h-[48px] items-center justify-center rounded-pill border border-night bg-transparent px-6 text-center text-[15px] leading-none font-medium text-night no-underline hover:bg-paper active:bg-paper disabled:opacity-60 ${press}`,
  text: `flex min-h-[48px] items-center justify-center text-[15px] font-medium text-night underline underline-offset-4 hover:text-stage-deep active:text-stage-deep ${press}`,
};

/** A button's classes, for a plain `<button>` or `<a>` where importing Button.tsx (and with
 *  it `next/link`) would add client code to a layout (src/components/live/DemoBar.tsx). */
export function buttonClassName(variant: Variant = "primary", className?: string): string {
  return cn(styles[variant], className);
}
