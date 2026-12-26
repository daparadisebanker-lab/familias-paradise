import type { ReactNode } from "react";

import { StaffShell } from "@/components/shell/StaffShell";
import type { NavItem } from "@/components/shell/staff-nav";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import type { StaffRole } from "@/lib/db";

/** Honest's jobs in the order of the day; each role sees its own (the pages check again). */
const NAV: (NavItem & { roles: readonly StaffRole[] })[] = [
  { href: "/honest", label: "Producción", icon: "semana", roles: AREA_ROLES.honestKitchen },
  {
    href: "/honest/etiquetas",
    label: "Etiquetas",
    icon: "evidencia",
    roles: AREA_ROLES.honestKitchen,
  },
  { href: "/honest/entrega", label: "Entrega", icon: "envio", roles: AREA_ROLES.honestDelivery },
  {
    href: "/honest/pagos",
    label: "Pagos",
    icon: "respuestas",
    also: ["/honest/pedidos"],
    roles: AREA_ROLES.honestManager,
  },
  { href: "/honest/menus", label: "Menús", icon: "calendario", roles: AREA_ROLES.honestManager },
  {
    href: "/honest/productos",
    label: "Productos",
    icon: "borrador",
    roles: AREA_ROLES.honestManager,
  },
];
const WHO: Partial<Record<StaffRole, string>> = {
  honest_manager: "Administración",
  kitchen: "Cocina",
  distribution: "Distribución",
};

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireStaff(AREA_ROLES.honest);
  return (
    <StaffShell
      area="Honest"
      who={WHO[actor.role]}
      nav={NAV.filter((n) => n.roles.includes(actor.role)).map(({ href, label, icon, also }) => ({
        href,
        label,
        icon,
        also,
      }))}
    >
      {children}
    </StaffShell>
  );
}
