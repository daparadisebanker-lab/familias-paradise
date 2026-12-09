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
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
