import Link from "next/link";
import { redirect } from "next/navigation";

import { Decision } from "@/components/student/Decision";
import { requireStudent } from "@/lib/auth/guards";
import { requestClock } from "@/lib/request-clock";
import { loadStudentHome } from "@/lib/student/submissions";

import { DeclineForm } from "./DeclineForm";

export const metadata = { title: "Esta semana prefiero no compartir" };

/**
 * E9-01: the student may decline to share this week. Any draft is cleared (what is not
 * shared is not kept). The tutor sees the decision and, only if the student agrees here,
 * may send their own line alone.
 */
export default async function DeclinePage() {
  const actor = await requireStudent();
  const home = await loadStudentHome(actor, (await requestClock()).now());
  if (!home.open || (home.progress !== "sin_empezar" && home.progress !== "borrador")) {
    redirect("/estudiante");
  }
  return (
    <Decision eyebrow="Esta semana" title="Puede no compartir esta semana.">
      <p className="m-0">
        Es una decisión suya y no necesita explicarla. Su tutoría sabrá que esta semana no escribe.
        {home.submission?.moment ? " Lo que tenía escrito se borra." : ""}
      </p>
      <DeclineForm />
      <Link
        href="/estudiante"
        className="flex min-h-[48px] items-center justify-center text-[15px] font-medium underline underline-offset-4"
      >
        Volver a escribir
      </Link>
    </Decision>
  );
}
