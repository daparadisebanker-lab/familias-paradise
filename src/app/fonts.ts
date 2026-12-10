import localFont from "next/font/local";

/**
 * The three voices of the product (DESIGN_GUIDE §2). Latin subsets are vendored in
 * ./fonts (from @fontsource, OFL 1.1) so builds never depend on the network. They are cut
 * down further by scripts/fonts/subset.py: Latin-1, general punctuation, € ™ − ↑ ↓, and
 * only the OpenType features in use (kern, liga, calt, lnum, tnum, pnum, frac, locl, ccmp).
 * Each family is exposed as a CSS variable that design tokens read.
 *
 * Preload decision (DESIGN_GUIDE §7: a window page under 300 KB before the photo, on 4G):
 * no family is preloaded. `preload` applies to every file of a family, so preloading all
 * three would push ~165 KB of fonts ahead of the page on every route, most of it faces the
 * screen does not use (italics, 500 weights). With `display: swap` the text paints at once
 * in the metric-adjusted fallback and swaps when the face arrives; the browser fetches only
 * the faces the page actually uses. tests/e2e measures V01's transfer and holds it under
 * 300 KB before the photo.
 */
export const voice = localFont({
  variable: "--font-cormorant",
  display: "swap",
  preload: false,
  fallback: ["Georgia", "serif"],
  src: [
    { path: "./fonts/cormorant-garamond-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/cormorant-garamond-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/cormorant-garamond-latin-500-italic.woff2", weight: "500", style: "italic" },
    { path: "./fonts/cormorant-garamond-latin-600-italic.woff2", weight: "600", style: "italic" },
  ],
});

export const ui = localFont({
  variable: "--font-hanken",
  display: "swap",
  preload: false,
  fallback: ["system-ui", "sans-serif"],
  src: [
    { path: "./fonts/hanken-grotesk-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/hanken-grotesk-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/hanken-grotesk-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
});

export const mono = localFont({
  variable: "--font-dm-mono",
  display: "swap",
  preload: false,
  fallback: ["ui-monospace", "monospace"],
  src: [
    { path: "./fonts/dm-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/dm-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
});

export const fontVariables = `${voice.variable} ${ui.variable} ${mono.variable}`;
