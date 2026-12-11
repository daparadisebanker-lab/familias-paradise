import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Familias Paradise",
    short_name: "Paradise",
    description: "La ventana de la semana de su hijo o hija.",
    lang: "es-PE",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F1ECE0",
    theme_color: "#F1ECE0",
    // The «Familias Paradise» wordmark, stacked, cream on night: neutral, never a stage colour
    // (a family with children in two stages sees one icon). The SVGs come from
    // scripts/brand/wordmark.py, the PNGs from scripts/brand/icons.mjs; the maskable icon
    // keeps the whole wordmark inside the central safe circle (radius 40 %).
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
