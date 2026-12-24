import Link from "next/link";
import type { ReactNode } from "react";

import { OpenCaseForm, RecordButton } from "@/components/bienestar/forms";
import { StaffPageHead, WorkState } from "@/components/docente/parts";
import { ModuleGrid } from "@/components/shell/ModuleGrid";
import { staffNav } from "@/components/shell/staff-nav";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EmptyState, Record, TextLink, cn } from "@/components/ui";
import { ArrowCircle, Initials } from "@/components/vivo";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { loadStaffConversations } from "@/lib/conversations/store";
import { formatDateTime, formatLongDate, limaDateKey, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { dueOf } from "@/lib/wellbeing/model";
import { loadWellbeingHome, type Referral } from "@/lib/wellbeing/store";

export const metadata = { title: staffTitle("Bienestar") };

const long = (day: string) => formatLongDate(new Date(`${day}T12:00:00-05:00`));
const ROWS = "m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6";
const ROW = "border-t border-line py-4 first:border-0";

/**
 * Psychology's own home: what someone asked them to look at, what they said they would do
 * today, and the cases they follow. Its records are read by this team and by nobody else.
 */
export default async function WellbeingHome() {
  const actor = await requireStaff(AREA_ROLES.bienestar);
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const [home, talks] = await Promise.all([
    loadWellbeingHome(actor, now),
    loadStaffConversations(actor),
  ]);
  const reviews = talks.filter((c) => c.open && c.review);
  const open = home.cases.filter((c) => !c.closedAt);
  const closed = home.cases.filter((c) => c.closedAt);
  const due = home.followups.filter((f) => dueOf(f, today) !== "por_venir");
  const later = home.followups.filter((f) => dueOf(f, today) === "por_venir");
  const unread = home.referrals.filter((r) => !r.acknowledged);
  const read = home.referrals.filter((r) => r.acknowledged);
  const n = reviews.length + due.length + unread.length;
  const caseOf = (studentId: string) => open.find((c) => c.studentId === studentId);
  return (
    <main
      className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}
      data-live-kinds="mensaje caso"
    >
      <StaffPageHead
        icon="bienestar"
        eyebrow={`Bienestar · ${formatDateTime(now)}`}
        title={
          n === 0
            ? "Nada le espera por ahora."
            : n === 1
              ? "Una persona espera su mirada."
              : `${numberWord(n, true)} asuntos esperan su mirada.`
        }
        titleClassName="tablet:text-60 lg:text-76 lg:leading-[0.95]"
        lead="Los casos, las notas y los seguimientos de esta página los lee solo el equipo de Bienestar."
      />
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-8">
          {reviews.length ? (
            <Block title="Le piden mirar">
              <ul className={ROWS} data-reviews>
                {reviews.map((c) => {
                  const mine = caseOf(c.studentId);
                  return (
                    <li key={c.id} className={cn(ROW, "flex flex-wrap items-center gap-4")}>
                      <Initials name={c.student} />
                      <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1">
                        <Link
                          href={`/docente/mensajes/${c.id}`}
                          prefetch={false}
                          className="inline-flex min-h-[44px] items-center font-voice text-24 leading-[1.15] font-semibold text-night underline-offset-4 hover:underline"
                        >
                          {c.subject}
                        </Link>
                        <Record>
                          {c.student} · {c.section} · {formatDateTime(c.lastAt)}
                        </Record>
                      </div>
                      {mine ? (
                        <TextLink
                          href={`/bienestar/caso/${mine.id}`}
                          className="inline-flex min-h-[44px] items-center"
                        >
                          Ver el caso
                        </TextLink>
                      ) : (
                        <OpenCaseForm
                          label={`Abrir seguimiento de ${c.student}`}
                          origin={{
                            studentId: c.studentId,
                            origin: "conversacion",
                            originId: c.id,
                          }}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </Block>
          ) : null}
          {unread.length ? (
            <Block
              title="Derivaciones por leer"
              lead="De los tutores, según el protocolo de semana difícil."
            >
              <Referrals items={unread} />
            </Block>
          ) : null}
          <Block title="Casos que acompaña">
            {open.length ? (
              <ul
                className="m-0 grid list-none grid-cols-1 gap-4 p-0 tablet:grid-cols-2"
                data-cases
              >
                {open.map((c) => (
                  <li
                    key={c.id}
                    className="relative flex min-h-[160px] flex-col justify-between gap-6 rounded-panel surface-night p-6 text-on-night focus-within:outline-2 focus-within:outline-offset-2"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <h3 className="m-0 font-voice text-30 leading-[1.05] font-semibold">
                        <Link
                          href={`/bienestar/caso/${c.id}`}
                          prefetch={false}
                          className="text-on-night no-underline outline-none after:absolute after:inset-0"
                        >
                          {c.student}
                        </Link>
                      </h3>
                      <ArrowCircle />
                    </div>
                    <p className="m-0 text-14 text-on-night-muted">
                      {c.section}
                      <br />
                      {c.nextDue ? `Próximo paso: ${long(c.nextDue)}` : "Sin próximo paso"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No acompaña ningún caso ahora.">
                Un caso se abre desde una derivación o desde una conversación en la que le piden
                mirar.
              </EmptyState>
            )}
          </Block>
          {read.length ? (
            <details data-read-referrals>
              <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4">
                Derivaciones leídas, últimos treinta días
              </summary>
              <Referrals items={read} />
            </details>
          ) : null}
          {closed.length ? (
            <details>
              <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4">
                Casos cerrados
              </summary>
              <ul className={ROWS}>
                {closed.map((c) => (
                  <li key={c.id} className={ROW}>
                    <TextLink
                      href={`/bienestar/caso/${c.id}`}
                      className="inline-flex min-h-[44px] items-center"
                    >
                      {c.student} · {c.section}
                    </TextLink>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
        <Block title="Sus seguimientos">
          {home.followups.length ? (
            <ul className={ROWS} data-followups>
              {[...due, ...later].map((f) => {
                const when = dueOf(f, today);
                return (
                  <li key={f.id} className={cn(ROW, "flex flex-col items-start gap-2")}>
                    <WorkState kind={when === "por_venir" ? "por_venir" : "pendiente"}>
                      {when === "hoy"
                        ? "Hoy"
                        : when === "vencido"
                          ? `Era para el ${long(f.dueOn)}`
                          : long(f.dueOn)}
                    </WorkState>
                    <p className="m-0">{f.what}</p>
                    <TextLink
                      href={`/bienestar/caso/${f.caseId}`}
                      className="inline-flex min-h-[44px] items-center text-14"
                    >
                      {f.student} · {f.section}
                    </TextLink>
                    {when === "por_venir" ? null : (
                      <RecordButton id={f.id} does="hecho" label={`Marcar hecho: ${f.what}`} />
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="m-0 text-muted">
              Cuando anote un próximo paso en un caso, lo verá aquí el día que toca.
            </p>
          )}
        </Block>
      </div>
      <ModuleGrid items={staffNav(actor.role).slice(1)} />
    </main>
  );
}

function Block({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="m-0 text-20 font-semibold">{title}</h2>
      {lead ? <p className="m-0 text-14 text-muted">{lead}</p> : null}
      {children}
    </section>
  );
}

function Referrals({ items }: { items: Referral[] }) {
  return (
    <ul className={ROWS} data-referrals>
      {items.map((r) => (
        <li key={r.id} className={cn(ROW, "flex flex-wrap items-center gap-4")}>
          <Initials name={r.student} />
          <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1">
            <p className="m-0 font-voice text-24 leading-[1.15] font-semibold">{r.student}</p>
            <p className="m-0 text-14">{r.reason}</p>
            <Record>
              {r.section} · {r.by} · {formatDateTime(r.at)}
            </Record>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {r.acknowledged ? null : (
              <RecordButton
                id={r.id}
                does="leida"
                label={`Marcar leída la derivación de ${r.student}`}
              />
            )}
            <OpenCaseForm
              label={`Abrir seguimiento de ${r.student}`}
              origin={{ studentId: r.studentId, origin: "derivacion", originId: r.id }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
