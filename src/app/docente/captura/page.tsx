import { Placeholder } from "@/components/shell/Placeholder";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Captura" };

export default async function Page() {
  await requireStaff(AREA_ROLES.docente);
  return (
    <Placeholder
      title="Grabar un momento en treinta segundos."
      tickets="E2-01 · E2-02 · E2-03 · E2-05 · E2-06 · V07"
    />
  );
}
