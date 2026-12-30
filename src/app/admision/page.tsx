import Link from "next/link";

import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { StageTag, ButtonLink, EmptyState, Record, cn } from "@/components/ui";
import { ArrowCircle } from "@/components/vivo";
import { levelLabel, teamStep, type TeamStep } from "@/lib/admission/model";
import { loadInvitations, type Invitation } from "@/lib/admission/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { formatDate, formatDateTime, limaDateKey, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: staffTitle("Admisión") };

/** What the row says about where it stands, from its records. */
function standing(i: Invitation, step: TeamStep, today: string): string {
  if (step === "por_aprobar") return `Por aprobar · lo escribió ${i.moment!.author}`;
  if (step === "por_escribir")
    return i.moment?.returnNote
      ? "Por escribir · volvió con una nota"
      : i.moment
        ? "Por escribir · hay un borrador"
        : "Por escribir";
  if (step === "entregado") return "La familia ya puede leerlo";
  if (step === "sin_momento") return "La familia no autorizó un Momento";
  if (limaDateKey(i.visitAt) < today) return "Falta registrar si vinieron";
  if (i.confirmedAt) return "Visita confirmada";
  return i.openedAt ? "Abrió la invitación" : "Todavía no abre la invitación";
}

/**
 * Admission: the families that visit, by what each one waits for. The request, the payment
 * and the documents stay on the public site; here, the child.
 */
export default async function AdmissionHome() {
  const actor = await requireStaff(AREA_ROLES.admision);
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const all = (await loadInvitations(actor, now)).map((i) => ({ i, step: teamStep(i) }));
  const at = (...steps: TeamStep[]) => steps.flatMap((step) => all.filter((x) => x.step === step));
  const moments = at("por_aprobar", "por_escribir");
  const waiting = moments.length;
  return (
    <main className={cn("flex flex-col gap-12 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="futuro"
        eyebrow={`Admisión · ${formatDateTime(now)}`}
        title={
          waiting === 0
            ? "Cada familia tiene su respuesta."
            : waiting === 1
              ? "Una familia espera su primer Momento."
              : `${numberWord(waiting, true)} familias esperan su primer Momento.`
        }
        titleClassName="tablet:text-60 lg:text-76 lg:leading-[0.95]"
      >
        <ButtonLink href="/admision/nueva" className="mt-2 self-start tablet:w-auto">
          Invitar a una familia
        </ButtonLink>
      </StaffPageHead>
      {all.length === 0 ? (
        <EmptyState title="Todavía no hay invitaciones.">
          Prepare la primera cuando una familia tenga su visita separada.
        </EmptyState>
      ) : null}
      <div
        className={cn(
          "grid grid-cols-1 items-start gap-12",
          waiting > 0 && "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]",
        )}
      >
        {waiting > 0 ? (
          <section className="flex min-w-0 flex-col gap-4" data-lane="momentos">
            <h2 className="m-0 text-20 font-semibold">Su primer Momento</h2>
            <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 tablet:grid-cols-2">
              {moments.map(({ i, step }) => (
                <li key={i.id} data-stage={STAGE_ATTR[i.stage]} className="flex min-w-0">
                  <Link
                    href={`/admision/${i.id}`}
                    prefetch={false}
                    data-family={i.childName}
                    className="flex min-h-[240px] w-full min-w-0 flex-col justify-between gap-6 rounded-panel bg-stage-tint bg-(image:--material-tint) p-6 text-night no-underline"
                  >
                    <span className="flex items-start justify-between gap-4">
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere]">
                          {i.childName}
                        </span>
                        <span className="text-14">{levelLabel(i.stage, i.level)}</span>
                      </span>
                      <ArrowCircle />
                    </span>
                    <span className="flex flex-col gap-1">
                      <span className="font-semibold">{standing(i, step, today)}</span>
                      <Record tone="inherit">
                        Familia {i.familyName} · vino el {formatDate(i.visitedAt!)}
                      </Record>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <div className="flex min-w-0 flex-col gap-8">
          <Rows title="Visitas" rows={at("por_visitar")} today={today} />
          <Rows title="Momentos entregados" rows={at("entregado")} today={today} />
          <Rows title="Sin autorización" rows={at("sin_momento")} today={today} />
        </div>
      </div>
    </main>
  );
}

function Rows({
  title,
  rows,
  today,
}: {
  title: string;
  rows: { i: Invitation; step: TeamStep }[];
  today: string;
}) {
  if (rows.length === 0) return null;
  return (
    <section className="flex min-w-0 flex-col gap-4" data-lane={title}>
      <h2 className="m-0 text-20 font-semibold">{title}</h2>
      <ul className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6">
        {rows.map(({ i, step }) => (
          <li
            key={i.id}
            data-stage={STAGE_ATTR[i.stage]}
            className="border-t border-line first:border-0"
          >
            <Link
              href={`/admision/${i.id}`}
              prefetch={false}
              data-family={i.childName}
              className="flex items-center justify-between gap-4 py-4 text-night no-underline"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <StageTag>
                  {levelLabel(i.stage, i.level)} · {formatDateTime(i.visitAt)}
                </StageTag>
                <span className="font-voice text-24 leading-[1.15] font-semibold [overflow-wrap:anywhere]">
                  {i.childName}, familia {i.familyName}
                </span>
                <span className="text-14 text-muted">{standing(i, step, today)}</span>
              </span>
              <ArrowCircle className="shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
