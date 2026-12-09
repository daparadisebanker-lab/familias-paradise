import { Placeholder } from "@/components/shell/Placeholder";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Revisión" };

export default async function Page() {
  await requireStaff(AREA_ROLES.docente);
  return (
    <Placeholder
      title="La revisión del viernes."
      tickets="E4-01 · E4-02 · E4-03 · E4-04 · E4-05 · V08"
    />
  );
}
