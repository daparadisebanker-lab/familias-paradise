import { Placeholder } from "@/components/shell/Placeholder";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Respuestas" };

export default async function Page() {
  await requireStaff(AREA_ROLES.docente);
  return <Placeholder title="Lo que respondieron las familias." tickets="E7-03 · E7-04 · D03" />;
}
