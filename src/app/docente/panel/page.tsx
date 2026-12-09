import { Placeholder } from "@/components/shell/Placeholder";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Mi sección" };

export default async function Page() {
  await requireStaff(AREA_ROLES.docente);
  return <Placeholder title="Su sección esta semana." tickets="E12-01 · E2-04 · D03" />;
}
