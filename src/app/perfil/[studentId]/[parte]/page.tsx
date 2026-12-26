import { notFound } from "next/navigation";
import { z } from "zod";

import { StaffPageHead } from "@/components/docente/parts";
import { PartForm } from "@/components/perfil/forms";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { TextLink, cn } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { PART_TITLE, PARTS } from "@/lib/profile/model";
import { current, loadStaffProfile, ofPart } from "@/lib/profile/store";

export const metadata = { title: staffTitle("Registrar un dato") };

/** The office records one part itself: a paper form or a call. One part, never a long form. */
export default async function OfficePartPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string; parte: string }>;
  searchParams: Promise<{ hogar?: string | string[] }>;
}) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const { studentId, parte } = await params;
  const id = z.uuid().safeParse(studentId);
  const part = z.enum(PARTS).safeParse(parte);
  const profile = id.success && part.success ? await loadStaffProfile(actor, id.data) : null;
  if (!profile || !part.success) notFound();
  const { student: st, adults, records } = profile;
  const shared = part.data === "hogar" || part.data === "emergencia";
  const household = shared ? Number((await searchParams).hogar) : 0;
  if (shared && !adults.some((a) => a.household === household)) notFound();
  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="estudiante"
        eyebrow={`${st.shortName} · ${st.sectionName}`}
        title={part.data === "hogar" ? "Su casa" : PART_TITLE[part.data]}
        lead={
          part.data === "pago"
            ? "Uno de sus apoderados con vínculo verificado. Solo esa persona y la oficina lo leen."
            : "Registre lo que la familia le dio en persona, por teléfono o en un documento."
        }
      >
        <TextLink
          href={`/perfil/${st.id}#administracion`}
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Volver al perfil
        </TextLink>
      </StaffPageHead>
      <PartForm
        by="oficina"
        part={part.data}
        studentId={st.id}
        household={household}
        data={current(ofPart(records, part.data, household))?.data ?? null}
        guardians={adults.filter((a) => a.verified).map((a) => ({ id: a.id, name: a.name }))}
      />
    </main>
  );
}
