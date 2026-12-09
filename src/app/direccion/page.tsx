import { Placeholder } from "@/components/shell/Placeholder";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Dirección" };

export default async function Page() {
  await requireStaff(AREA_ROLES.direccion);
  return <Placeholder title="Cobertura, equidad y calidad de la semana." tickets="E12-02 · G01" />;
}
