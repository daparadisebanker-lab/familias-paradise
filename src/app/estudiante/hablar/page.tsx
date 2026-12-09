import { Eyebrow } from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";
import { requestClock } from "@/lib/request-clock";
import { loadStudentHome } from "@/lib/student/submissions";

import { requestTalkAction } from "../actions";
import { ActionForm } from "../ActionForm";

export const metadata = { title: "Hablar con mi tutoría" };

/**
 * Safeguarding path: a request to talk, with no text (nothing to read, nothing to leak).
 * The tutor sees "quiere hablar" and finds the student in person.
 */
export default async function TalkPage() {
  const actor = await requireStudent();
  const home = await loadStudentHome(actor, (await requestClock()).now());
  const who = home.tutor?.displayName ?? "su tutoría";
  return (
    <main className="flex flex-1 flex-col gap-6 px-6 pt-8 pb-12">
      <Eyebrow as="h1">Hablar con {who}</Eyebrow>
      {home.talkRequested ? (
        <div role="status" className="flex flex-col gap-4">
          <p className="m-0 font-voice text-38 leading-[1.1] font-semibold tracking-[-0.02em]">
            Ya lo sabe.
          </p>
          <p className="m-0">
            {who} recibió su pedido y le buscará en persona, normalmente en la próxima tutoría.
          </p>
        </div>
      ) : (
        <>
          <p className="m-0 font-voice text-38 leading-[1.1] font-semibold tracking-[-0.02em]">
            Puede pedir hablar, sin escribir nada.
          </p>
          <p className="m-0">
            {who} recibe solo un aviso de que quiere hablar. No tiene que explicar de qué. Le
            buscará en persona.
          </p>
          <ActionForm
            action={requestTalkAction}
            label="Quiero hablar"
            pendingLabel="Avisando…"
            variant="primary"
          />
        </>
      )}
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <p className="m-0 font-medium">Si es algo que no puede esperar</p>
        <p className="m-0 text-muted">
          Hoy mismo, busque a cualquier profesor o al área de psicología del colegio. Le escucharán.
        </p>
      </div>
    </main>
  );
}
