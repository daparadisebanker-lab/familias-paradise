import { PRODUCT_NAME } from "@/lib/brand";

/**
 * The installed app of the school's team: «Staff Paradise», with its own icon and its own
 * door, beside the families' app (src/app/manifest.ts). The `id` keeps the two apart on a
 * phone that has both (a teacher who is also a parent).
 */
export function GET() {
  return new Response(
    JSON.stringify({
      id: "/staff",
      name: PRODUCT_NAME.staff,
      short_name: "Staff",
      description: "El portal del equipo de Paradise International College.",
      lang: "es-PE",
      start_url: "/entrar/colegio",
      scope: "/",
      display: "standalone",
      background_color: "#F1ECE0",
      theme_color: "#F1ECE0",
      icons: [
        { src: "/staff-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        { src: "/staff-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/staff-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        {
          src: "/staff-icon-maskable.svg",
          sizes: "any",
          type: "image/svg+xml",
          purpose: "maskable",
        },
        {
          src: "/staff-icon-maskable-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    }),
    { headers: { "content-type": "application/manifest+json" } },
  );
}
