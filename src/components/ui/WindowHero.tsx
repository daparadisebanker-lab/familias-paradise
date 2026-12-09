"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";

/**
 * The window: the signature element (DESIGN_GUIDE §3, §4). A stage-tint field holding the
 * week's photo, a cream mullion cross and two night shutters that slide apart once per
 * visit. Returning in the same browser session, it is already open. With reduced motion
 * it is simply open (tokens.css). With no photo there is no window: return nothing and let
 * the screen open with type.
 */
export function WindowHero({
  photo,
  windowKey,
  height = 400,
}: {
  photo: { src: string; alt: string } | null | undefined;
  /** Identifies this window for "opened once per session" (e.g. the window id). */
  windowKey: string;
  height?: 400 | 320;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const storageKey = `fp-window-opened:${windowKey}`;
    try {
      if (sessionStorage.getItem(storageKey)) {
        el.dataset.open = "true";
      } else {
        sessionStorage.setItem(storageKey, "1");
      }
    } catch {
      // Storage unavailable (private mode): the window simply opens each time.
    }
  }, [windowKey]);

  if (!photo) return null;

  return (
    <div ref={ref} className="fp-window relative overflow-hidden bg-stage-tint" style={{ height }}>
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes="(min-width: 560px) 560px, 100vw"
        className="object-cover"
        priority
        // Private, signed media: never cached by the shared image optimiser.
        unoptimized
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 bottom-0 left-1/2 -ml-px w-[2px] bg-ground"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-0 left-0 -mt-px h-[2px] bg-ground"
      />
      <div
        aria-hidden="true"
        className="shutter-l pointer-events-none absolute top-0 bottom-0 left-0 w-1/2 bg-night"
      />
      <div
        aria-hidden="true"
        className="shutter-r pointer-events-none absolute top-0 right-0 bottom-0 w-1/2 bg-night"
      />
    </div>
  );
}
