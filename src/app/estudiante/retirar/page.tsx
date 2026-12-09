import Link from "next/link";
import { redirect } from "next/navigation";

import { Eyebrow } from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";
import { requestClock } from "@/lib/request-clock";
import { loadStudentHome } from "@/lib/student/submissions";

import { withdrawAction } from "../actions";
import { ActionForm } from "../ActionForm";

export const metadata = { title: "Retirar mi texto" };

/** E9-01: withdrawing is final for the week, so it is confirmed on its own page. */
export default async function WithdrawPage() {
  const actor = await requireStudent();
  const home = await loadStudentHome(actor, (await requestClock()).now());
  if (!home.open || (home.progress !== "con_tutor" && home.progress !== "aprobada")) {
    redirect("/estudiante");
  }
  return (
    <main className="flex flex-1 flex-col gap-6 px-6 pt-8 pb-12">
      <Eyebrow as="h1">Retirar mi texto</Eyebrow>
      <p className="m-0 font-voice text-38 leading-[1.1] font-semibold tracking-[-0.02em]">
        ¿Retirar lo que escribió esta semana?
      </p>
      <p className="m-0">
        Su tutoría ya no lo enviará y su familia no lo recibirá. Esta semana no podrá enviarlo de
        nuevo.
      </p>
      <p className="m-0 text-muted">Si solo quiere cambiar algo, puede editarlo sin retirarlo.</p>
      <ActionForm
        action={withdrawAction}
        label="Retirar mi texto"
        pendingLabel="Retirando…"
        variant="primary"
      />
      <Link
        href="/estudiante"
        className="flex min-h-[48px] items-center justify-center text-[15px] font-medium underline underline-offset-4"
      >
        Volver sin retirarlo
      </Link>
    </main>
  );
}
