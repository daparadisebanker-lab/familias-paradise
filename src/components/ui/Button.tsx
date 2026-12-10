import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "./cn";

type Variant = "primary" | "secondary" | "text";

// Primary 56 px night; secondary 48 px with a 1 px night border; text link underlined.
// DESIGN_GUIDE §3 sets secondary and text labels at 15 px, the one size off the type scale.
// Pressed: the surface changes and the control gives a little (scale .98), 150 ms; a
// disabled control does not respond. Hover stays behind (hover:hover) as Tailwind v4 does.
const press = "transition-state not-disabled:active:scale-[.98]";
const styles: Record<Variant, string> = {
  primary: `flex min-h-[56px] w-full items-center justify-center rounded-sm bg-night px-8 text-center text-16 leading-none font-semibold text-on-night no-underline hover:bg-night-soft active:bg-night-soft disabled:opacity-60 ${press}`,
  secondary: `flex min-h-[48px] items-center justify-center rounded-sm border border-night bg-transparent px-6 text-center text-[15px] leading-none font-medium text-night no-underline hover:bg-paper active:bg-paper disabled:opacity-60 ${press}`,
  text: `flex min-h-[48px] items-center justify-center text-[15px] font-medium text-night underline underline-offset-4 hover:text-stage-deep active:text-stage-deep ${press}`,
};

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type={type} className={cn(styles[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; children: ReactNode }) {
  return <Link className={cn(styles[variant], className)} {...props} />;
}

/** Inline underlined link inside running text. */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "font-medium underline underline-offset-4 transition-state hover:text-stage-deep active:text-stage-deep",
        className,
      )}
      {...props}
    />
  );
}
