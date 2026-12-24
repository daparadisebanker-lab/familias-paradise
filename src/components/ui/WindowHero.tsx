"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";

import { OPENED_WINDOWS_COOKIE } from "./window-cookie";

/**
 * The window: the signature element (DESIGN_GUIDE §3, §4). A stage-tint field holding the
 * week's photo, a cream mullion cross and two night shutters that slide apart once per
 * visit. Returning in the same browser session, it is already open. With reduced motion
 * it is simply open (tokens.css). With no photo there is no window: return nothing and let
 * the screen open with type.
 *
 * The shutters wait for the photo to decode (at most PHOTO_WAIT_MS) before they open.
 *
 * `initiallyOpen` lets the server render a returning visit already open (it reads the
 * session cookie OPENED_WINDOWS_COOKIE), so the shutters never replay before hydration.
 * `srcSet`/`sizes` serve a resized private image (family window, E6-06). The hero only ever
 * holds the week's photo (drawings sit in their own `contain` slot on paper), so it covers
 * the field, framed a little above centre (faces) unless `--focal` says otherwise.
 */
/** Longest the shutters wait for the photo before opening anyway. */
const PHOTO_WAIT_MS = 600;

export function WindowHero({
  photo,
  windowKey,
  height = 400,
  initiallyOpen = false,
}: {
  photo: { src: string; alt: string; srcSet?: string; sizes?: string } | null | undefined;
  /** Identifies this window for "opened once per session" (e.g. the window id). */
  windowKey: string;
  height?: 400 | 320;
  initiallyOpen?: boolean;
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
    rememberOpened(windowKey);

    // The shutters wait for the photo (they arrive paused: data-wait, globals.css), so on a
    // slow connection they never open onto an empty tint. Released when the photo has
    // decoded, or after PHOTO_WAIT_MS at most.
    if (el.dataset.wait !== "true") return;
    const release = () => {
      delete el.dataset.wait;
    };
    const img = el.querySelector("img");
    const cap = window.setTimeout(release, PHOTO_WAIT_MS);
    if (!img || img.complete) release();
    else img.decode().then(release, release);
    return () => window.clearTimeout(cap);
  }, [windowKey]);

  if (!photo) return null;

  return (
    <div
      ref={ref}
      data-open={initiallyOpen ? "true" : undefined}
      data-wait={initiallyOpen ? undefined : "true"}
      className="fp-window relative overflow-hidden bg-stage-tint"
      style={{ height }}
    >
      {photo.srcSet ? (
        // Private, signed and already resized by the family media route: plain <img>, so
        // the browser picks the device width from srcset and nothing passes the optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo.src}
          srcSet={photo.srcSet}
          sizes={photo.sizes ?? "(min-width: 560px) 560px, 100vw"}
          alt={photo.alt}
          fetchPriority="high"
          decoding="async"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover object-[var(--focal,50%_40%)]"
        />
      ) : (
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes="(min-width: 560px) 560px, 100vw"
          className="object-cover object-[var(--focal,50%_40%)]"
          priority
          // Private, signed media: never cached by the shared image optimiser.
          unoptimized
        />
      )}
      {/* Above the photo: no long-press "save image" on phones (no download affordance). */}
      <div aria-hidden="true" className="absolute inset-0" />
      <div
        aria-hidden="true"
        className="shutter-l pointer-events-none absolute top-0 bottom-0 left-0 w-1/2 bg-night bg-(image:--pattern-night)"
      />
      <div
        aria-hidden="true"
        className="shutter-r pointer-events-none absolute top-0 right-0 bottom-0 w-1/2 bg-night bg-(image:--pattern-night)"
      />
      {/* The mullion cross sits above the shutters: a closed window still reads as a window
          (as the closed window on /e/[token] does). */}
      <div
        aria-hidden="true"
        data-print="hide"
        className="pointer-events-none absolute top-0 bottom-0 left-1/2 -ml-px w-[2px] bg-ground"
      />
      <div
        aria-hidden="true"
        data-print="hide"
        className="pointer-events-none absolute top-1/2 right-0 left-0 -mt-px h-[2px] bg-ground"
      />
    </div>
  );
}

/** Add the window to the session cookie (no expiry: it ends with the browser session). */
function rememberOpened(windowKey: string) {
  try {
    const current = document.cookie
      .split("; ")
      .find((c) => c.startsWith(`${OPENED_WINDOWS_COOKIE}=`))
      ?.slice(OPENED_WINDOWS_COOKIE.length + 1);
    const keys = current ? decodeURIComponent(current).split(".") : [];
    const short = windowKey.replace(/[^a-z0-9-]/gi, "").slice(0, 36);
    if (!short || keys.includes(short)) return;
    const next = [...keys, short].slice(-12).join(".");
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${OPENED_WINDOWS_COOKIE}=${encodeURIComponent(next)}; Path=/; SameSite=Lax${secure}`;
  } catch {
    // Cookies unavailable: the window opens again on the next visit.
  }
}
