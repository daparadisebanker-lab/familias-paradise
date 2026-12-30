import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { FirstMoment } from "@/components/admision/FirstMoment";
import { ApprovalForm, MomentForm, RecordButton, SendCard } from "@/components/admision/forms";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { BackArrow, Eyebrow, FlagBlock, Record, StageTag, cn } from "@/components/ui";
import {
  consentMessage,
  inviteMessage,
  levelLabel,
  momentMessage,
  teamStep,
  type TeamStep,
} from "@/lib/admission/model";
import { invitationUrl, loadHosts, loadInvitation } from "@/lib/admission/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { formatDate, formatDateTime, formatLongDate, limaDateKey } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: staffTitle("Una familia") };

const PATH: { step: TeamStep; label: string }[] = [
  { step: "por_visitar", label: "Visita" },
  { step: "por_escribir", label: "Escribir" },
  { step: "por_aprobar", label: "Aprobar" },
  { step: "entregado", label: "Entregado" },
];

/** One visiting family: what it told us, and the one thing that comes next. */
export default async function InvitationDetail({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff(AREA_ROLES.admision);
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const i = await loadInvitation(actor, id.data);
  if (!i) notFound();
  const now = (await requestClock()).now();
  const step = teamStep(i);
  const url = invitationUrl(i);
  const day = formatDate(i.visitedAt ?? i.visitAt);
  const me = (await loadHosts(actor)).find((h) => h.id === actor.id)?.name ?? "";
  const mine = !i.moment || i.moment.authorId === actor.id;
  const approves = actor.role !== "admin" && i.moment?.authorId !== actor.id;
  const at = PATH.findIndex((p) => p.step === (step === "sin_momento" ? "por_escribir" : step));
  return (
    <main
      className={cn("flex flex-col gap-8 pt-8 pb-16 lg:gap-12 lg:pt-12", STAFF_GUTTER)}
      data-stage={STAGE_ATTR[i.stage]}
      data-step={step}
    >
      <header className="flex flex-col gap-6 rounded-panel bg-stage-tint bg-(image:--material-tint) p-6 text-night lg:p-8">
        <Link
          href="/admision"
          className="inline-flex min-h-[44px] items-center gap-2 self-start text-14 font-medium text-night no-underline"
        >
          <BackArrow />
          Admisión
        </Link>
        <div className="flex flex-col gap-3">
          <h1 className="m-0 font-voice text-60 leading-[0.95] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] lg:text-76">
            {i.childName}
          </h1>
          <p className="m-0">
            Familia {i.familyName} · {levelLabel(i.stage, i.level)}, {i.entryYear}
          </p>
          <Record tone="inherit">
            Visita: {formatDateTime(i.visitAt)} · Recibe: {i.host}
          </Record>
        </div>
        <ol className="m-0 grid list-none grid-cols-4 gap-2 p-0">
          {PATH.map((p, n) => (
            <li
              key={p.step}
              aria-current={n === at ? "step" : undefined}
              className={cn(
                "border-t-2 pt-2 text-12 tablet:text-14",
                n <= at ? "border-night" : "border-transparent",
                n === at && "font-semibold",
              )}
            >
              {p.label}
              {n < at ? <span className="sr-only"> (hecho)</span> : null}
            </li>
          ))}
        </ol>
      </header>

      {i.familyWords ? (
        <section className="flex max-w-[60ch] flex-col gap-3" data-family-words>
          <Eyebrow as="h2">Lo que la familia nos contó de {i.childName}</Eyebrow>
          <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium [overflow-wrap:anywhere] italic">
            «{i.familyWords}»
          </p>
        </section>
      ) : null}

      {step === "por_visitar" ? (
        <>
          {limaDateKey(i.visitAt) <= limaDateKey(now) ? (
            <Panel
              title="¿Vino la familia?"
              lead="Al marcarlo, puede escribir el Momento si la familia lo autorizó."
            >
              <RecordButton id={i.id} does="visitaron" />
            </Panel>
          ) : null}
          <Panel
            title="Enviar la invitación"
            lead="Usted la envía desde su WhatsApp. El sistema no envía nada por su cuenta."
          >
            <SendCard
              message={inviteMessage(i.familyName, i.visitAt, url)}
              path={new URL(url).pathname}
            />
          </Panel>
        </>
      ) : null}

      {step === "sin_momento" ? (
        <Panel
          title="Falta su autorización."
          lead={`Sin ella no se escribe nada de ${i.childName}. En su enlace, la familia puede autorizarlo o no hacer nada.`}
        >
          <SendCard message={consentMessage(i.familyName, url)} path={new URL(url).pathname} />
        </Panel>
      ) : null}

      {step === "por_escribir" ? (
        mine ? (
          <section className="flex flex-col gap-6">
            <h2 className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
              ¿Qué vio en {i.childName}?
            </h2>
            {i.moment?.returnNote ? (
              <FlagBlock title="Volvió con una nota">{i.moment.returnNote}</FlagBlock>
            ) : null}
            <MomentForm
              id={i.id}
              child={i.childName}
              author={i.moment?.author ?? me}
              day={day}
              initial={i.moment}
            />
          </section>
        ) : (
          <Panel
            title={`Lo escribe ${i.moment!.author}.`}
            lead="Cuando lo envíe, otra persona podrá aprobarlo aquí."
          />
        )
      ) : null}

      {step === "por_aprobar" ? (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
          <FirstMoment words={i.moment!} child={i.childName} author={i.moment!.author} day={day} />
          <div className="lg:sticky lg:top-6">
            {approves ? (
              <ApprovalForm id={i.id} version={i.moment!.version} />
            ) : (
              <Panel
                title="Espera a otra persona."
                lead="Lo aprueba la coordinación de la etapa o dirección, nunca quien lo escribió. Hasta entonces la familia no lo ve."
              />
            )}
          </div>
        </div>
      ) : null}

      {step === "entregado" ? (
        <>
          <Panel
            title="Avisar a la familia"
            lead={`Aprobado por ${i.moment!.approvedBy} el ${formatLongDate(i.moment!.approvedAt!)}. Ya se abre en su enlace.`}
          >
            <SendCard message={momentMessage(i.familyName, url)} path={new URL(url).pathname} />
          </Panel>
          <div className="max-w-[760px]">
            <FirstMoment
              words={i.moment!}
              child={i.childName}
              author={i.moment!.author}
              day={day}
            />
          </div>
        </>
      ) : null}

      <details className="border-t border-line pt-3">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-14 font-medium">
          Enlace y datos
        </summary>
        <div className="flex max-w-[60ch] flex-col gap-4 pt-3">
          <StageTag>
            {i.consentAt
              ? `Autorizó el Momento el ${formatDateTime(i.consentAt)}`
              : "No ha autorizado un Momento"}
          </StageTag>
          <p className="m-0 text-14 text-muted">
            Todo esto se borra solo el {formatLongDate(i.expiresAt)}. La familia puede borrarlo
            antes desde su enlace, y usted también si se lo pide.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <RecordButton id={i.id} does="enlace" />
            <DeleteStep id={i.id} />
          </div>
        </div>
      </details>
    </main>
  );
}

function DeleteStep({ id }: { id: string }) {
  return (
    <details>
      <summary className="flex min-h-[48px] cursor-pointer items-center text-[15px] font-medium underline underline-offset-4">
        Borrar esta familia
      </summary>
      <div className="flex flex-col items-start gap-3 pt-2">
        <p className="m-0 text-14 text-muted">
          Se borran la invitación, lo que escribió la familia y el Momento. No se puede deshacer.
        </p>
        <RecordButton id={id} does="borrar" />
      </div>
    </details>
  );
}

function Panel({ title, lead, children }: { title: string; lead: string; children?: ReactNode }) {
  return (
    <section className="flex max-w-[760px] flex-col gap-4 rounded-panel surface-paper p-6 lg:p-8">
      <h2 className="m-0 font-voice text-30 leading-[1.1] font-semibold">{title}</h2>
      <p className="m-0 text-muted">{lead}</p>
      {children}
    </section>
  );
}
