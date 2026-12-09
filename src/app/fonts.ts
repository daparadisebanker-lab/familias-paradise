import localFont from "next/font/local";

/**
 * The three voices of the product (DESIGN_GUIDE §2). Latin subsets are vendored in
 * ./fonts (from @fontsource, OFL 1.1) so builds never depend on the network.
 * Each family is exposed as a CSS variable that design tokens read.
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
