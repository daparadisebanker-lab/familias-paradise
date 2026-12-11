import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { buttonClassName, type Variant } from "./button-styles";
import { cn } from "./cn";

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type={type} className={buttonClassName(variant, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; children: ReactNode }) {
  return <Link className={buttonClassName(variant, className)} {...props} />;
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
