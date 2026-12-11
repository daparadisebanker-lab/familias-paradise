import { Decision } from "@/components/student/Decision";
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
  const urgent = (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      <p className="m-0 font-medium">Si es algo que no puede esperar</p>
      <p className="m-0 text-muted">
        Hoy mismo, busque a cualquier profesor o al área de psicología del colegio. Le escucharán.
      </p>
    </div>
  );
  return home.talkRequested ? (
    <Decision eyebrow={`Hablar con ${who}`} title="Ya lo sabe." status>
      <p className="m-0">
        {who} recibió su pedido y le buscará en persona, normalmente en la próxima tutoría.
      </p>
      {urgent}
    </Decision>
  ) : (
    <Decision eyebrow={`Hablar con ${who}`} title="Puede pedir hablar, sin escribir nada.">
      <p className="m-0">
        {who} recibe solo un aviso de que quiere hablar. No tiene que explicar de qué. Le buscará en
        persona.
      </p>
      <ActionForm
        action={requestTalkAction}
        label="Quiero hablar"
        pendingLabel="Avisando…"
        variant="primary"
      />
      {urgent}
    </Decision>
  );
}
