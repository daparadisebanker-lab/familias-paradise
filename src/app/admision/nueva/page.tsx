import { InviteForm } from "@/components/admision/forms";
import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { cn } from "@/components/ui";
import { LEVEL_OPTIONS } from "@/lib/admission/model";
import { loadHosts, loadMyStages } from "@/lib/admission/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { limaDateKey } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: staffTitle("Nueva invitación") };

export default async function NewInvitation() {
  const actor = await requireStaff(AREA_ROLES.admision);
  const today = limaDateKey((await requestClock()).now());
  const [hosts, stages] = await Promise.all([loadHosts(actor), loadMyStages(actor)]);
  const year = Number(today.slice(0, 4));
  return (
    <main className={cn("flex max-w-[960px] flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="futuro"
        eyebrow="Admisión · Nueva invitación"
        title="¿A quién esperamos?"
        lead="Solo lo necesario para recibirlos. El teléfono, los documentos y los pagos siguen en el registro de admisión."
      />
      <InviteForm
        grades={LEVEL_OPTIONS.filter((o) => stages.includes(o.stage))}
        hosts={hosts}
        me={actor.id}
        years={[year, year + 1]}
        today={today}
      />
    </main>
  );
}
