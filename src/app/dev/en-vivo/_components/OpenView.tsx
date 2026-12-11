"use client";

import type { ReactNode } from "react";

/**
 * Opens one view of the live demo in its own window (named, so a second click reuses it).
 * Without script it is an ordinary link that opens a new tab.
 */
export function OpenView({
  href,
  name,
  className,
  children,
}: {
  href: string;
  name: "fp-docente" | "fp-familia";
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target={name}
      className={className}
      data-open-view={name}
      onClick={(e) => {
        const features =
          name === "fp-familia" ? "popup,width=430,height=900" : "popup,width=1280,height=860";
        const w = window.open(href, name, features);
        if (w) e.preventDefault();
      }}
    >
      {children}
    </a>
  );
}
