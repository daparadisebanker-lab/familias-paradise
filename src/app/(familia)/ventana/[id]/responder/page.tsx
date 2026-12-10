import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { BackArrow, FamilyScreen, Record } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { tutorByName, tutorRoleLine } from "@/lib/family/addressing";
import { loadReplyContext } from "@/lib/family/queries";
import { limaParts } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { ReplyRecorder } from "../../../_components/ReplyRecorder";

export const metadata = { title: "Responder" };

/** When the tutor will read it: on a weekend, Monday; otherwise within the 24 h promise. */
function readsWhen(now: Date): string {
  const p = limaParts(now);
  const weekend = p.weekday === 6 || p.weekday === 0 || (p.weekday === 5 && p.hour >= 16);
  return weekend ? "el lunes" : "en las próximas 24 horas";
}

/** V02 · Reply after dinner (E7-01, E7-02). */
export default async function ReplyPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const now = (await requestClock()).now();
  const ctx = await loadReplyContext(actor, id.data, now);
  if (!ctx) notFound();
  const s = ctx.student;
  const ey = s.stage === "early_years";
  const tutor = tutorRoleLine(s.tutorTitle);
  return (
    <FamilyScreen stage={STAGE_ATTR[s.stage]}>
      <header className="flex h-[56px] items-center justify-between gap-4 px-6">
        <Link
          href={`/ventana/${ctx.windowId}`}
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline transition-state hover:text-stage-deep active:text-stage-deep"
        >
          <BackArrow />
          La ventana
        </Link>
        <div className="font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase">
          {s.firstName} · {`sem\u00a0${ctx.weekNumber}`}
        </div>
      </header>
      <main className="flex flex-1 flex-col">
        <div className="flex flex-col gap-4 px-6 pt-6">
          <h1 className="m-0 font-voice text-48 leading-none font-semibold tracking-[-0.03em]">
            {ey ? "Después de la tarea" : "Después de la cena"}
          </h1>
          <div className="flex flex-col gap-1 border-t border-line pt-3">
            <Record>{ey ? "La tarea fue" : "La pregunta fue"}</Record>
            {ey ? (
              <p className="m-0 font-voice text-24 leading-[1.15] font-medium">{ctx.question}</p>
            ) : (
              <p className="hang-quote m-0 font-voice text-24 leading-[1.15] font-medium italic">
                «{ctx.question}»
              </p>
            )}
          </div>
        </div>
        <ReplyRecorder
          windowId={ctx.windowId}
          canVoice={ctx.canReplyByVoice}
          threadHref={`/hilo/${s.id}`}
          copy={{
            send: `Enviar a ${tutor}`,
            privacy: `Lo recibe solo ${tutor}.`,
            tutorName: tutorByName(s.tutorName, s.tutorTitle),
            mapaLabel: `Proponerle a ${s.firstName} sumarlo a ${ey ? "su camino" : "su Mapa Personal"}`,
            mapaSent: `Si ${s.firstName} está de acuerdo, queda en ${ey ? "su camino" : "su Mapa Personal"}.`,
            threadLabel: `Ver el hilo de ${s.firstName}`,
            readsWhen: readsWhen(now),
          }}
        />
      </main>
    </FamilyScreen>
  );
}
