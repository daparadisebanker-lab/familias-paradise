import { StaffPageHead } from "@/components/docente/parts";
import { OpenForm } from "@/components/mensajes/OpenForm";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EmptyState, TextLink, cn } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { loadAddressable } from "@/lib/conversations/store";

export const metadata = { title: "Escribir a una familia" };

/** SW-06 · the school starts: one verified guardian of a student of the person's sections. */
export default async function NewMessagePage({
  searchParams,
}: {
  searchParams: Promise<{ familia?: string | string[] }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const families = await loadAddressable(actor);
  // From a student's profile: already chosen, when it is one of this person's families.
  const asked = (await searchParams).familia;
  const chosen = families.find((f) => `${f.studentId}:${f.guardianId}` === asked);
  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="comunicacion"
        eyebrow="Mensajes"
        title="Escribir a una familia"
        lead="Lo lee solo la persona que elija, y la tutoría de la sección participa siempre."
      >
        <TextLink
          href="/docente/mensajes"
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Volver a los mensajes
        </TextLink>
      </StaffPageHead>
      {families.length === 0 ? (
        <EmptyState title="No tiene familias a quienes escribir.">
          Aparecen cuando la oficina le asigna una sección y confirma a sus apoderados.
        </EmptyState>
      ) : (
        <OpenForm
          side="colegio"
          options={families.map((f) => ({
            value: `${f.studentId}:${f.guardianId}`,
            label: `${f.student} · ${f.guardian}`,
            group: f.section,
          }))}
          selected={chosen ? `${chosen.studentId}:${chosen.guardianId}` : undefined}
          promise="La familia lo encuentra en Familias Paradise. Por ahora no se envía por WhatsApp ni por correo."
        />
      )}
    </main>
  );
}
