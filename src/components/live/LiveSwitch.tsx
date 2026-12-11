"use client";

import { useEffect } from "react";

/**
 * Live demo only: the student changed, so this view must sign in as that student's tutor
 * or guardian. Goes to the signed view link (src/app/dev/en-vivo/abrir) at once; the demo
 * bar also shows the same link, for a browser that blocks the move.
 */
export function LiveSwitch({ href }: { href: string }) {
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return null;
}
