import { Placeholder } from "@/components/shell/Placeholder";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Administración" };

export default async function Page() {
  await requireStaff(AREA_ROLES.admin);
  return (
    <Placeholder
      title="Nómina, secciones, vínculos y calendario."
      tickets="E1-03 · E1-06 · E1-09 · E1-10"
    />
  );
}
