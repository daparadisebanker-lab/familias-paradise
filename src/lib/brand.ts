import type { Metadata } from "next";

import type { StaffRole } from "@/lib/db";

/** One school, two portals: the families' and the team's (DESIGN_GUIDE §2, Wordmark). */
export type Product = "familias" | "staff";

export const PRODUCT_NAME: Record<Product, string> = {
  familias: "Familias Paradise",
  staff: "Staff Paradise",
};

/** The line beside «Staff Paradise»: the team the signed-in person belongs to. */
export const STAFF_TEAM: Record<StaffRole, string> = {
  teacher: "Docentes",
  tutor: "Docentes",
  coordinator: "Coordinación",
  psychology: "Bienestar",
  leadership: "Dirección",
  admin: "Administración",
  honest_manager: "Honest",
  kitchen: "Honest · Cocina",
  distribution: "Honest · Entrega",
};

/**
 * What a staff area's browser tab and installed app say: its own title, icon and manifest.
 * The template names the pages below a layout. A page beside that layout is in the same
 * segment, which Next leaves out of the template, so it takes `staffTitle` itself.
 */
export const STAFF_METADATA: Metadata = {
  title: { default: PRODUCT_NAME.staff, template: `%s · ${PRODUCT_NAME.staff}` },
  description: "El portal del equipo de Paradise International College.",
  applicationName: PRODUCT_NAME.staff,
  manifest: "/staff.webmanifest",
  icons: {
    icon: "/staff-icon.svg",
    apple: { url: "/staff-apple-touch-icon.png", sizes: "180x180" },
  },
};

export const staffTitle = (title: string) => ({ absolute: `${title} · ${PRODUCT_NAME.staff}` });
