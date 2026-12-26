import type { ReactNode } from "react";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

/** Above the loading boundary, so a person without this role gets a real 404. */
export default async function Layout({ children }: { children: ReactNode }) {
  await requireStaff(AREA_ROLES.honestDelivery);
  return children;
}
