import Link from "next/link";
import type { ReactNode } from "react";

import { StaffPageHead } from "@/components/docente/parts";
import { ModuleGrid } from "@/components/shell/ModuleGrid";
import { staffNav } from "@/components/shell/staff-nav";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { SubjectIcon } from "@/components/silabos/SubjectArt";
import { StageIcon, type StageIconName } from "@/components/stage/icons/StageIcon";
import { Record, TextLink, cn } from "@/components/ui";
import { ArrowCircle } from "@/components/vivo";
import { bimesterName } from "@/lib/academics/bimesters";
import { loadInvitations } from "@/lib/admission/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { loadCoordinationHome } from "@/lib/coordination/home";
import { formatDateTime, formatSection, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { courseSlug, gradeWords } from "@/lib/syllabus/model";

export const metadata = { title: staffTitle("Por revisar") };

/**
 * Coordination's home: what waits for this person's review, each item one tap from where it
 * is decided; then what their stages still lack. The school's figures stay in Dirección.
 */
export default async function CoordinationHome() {
  const actor = await requireStaff(AREA_ROLES.coordinacion);
  const now = (await requestClock()).now();
  const [h, invitations] = await Promise.all([
    loadCoordinationHome(actor, now),
    loadInvitations(actor, now),
  ]);
  const moments = invitations.filter(
    (i) => i.moment?.status === "en_revision" && i.moment.authorId !== actor.id,
  );
  const n =
    moments.length +
    h.syllabi.length +
    h.drafts.length +
    h.reviews.length +
    h.waiting.length +
    h.returned.length;
  return (
    <main
      className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}
      data-live-kinds="silabo horario mensaje caso comunicado_interno"
    >
      <StaffPageHead
        icon="controles"
        eyebrow={`Coordinación · ${formatDateTime(now)}`}
        title={
          n === 0
            ? "Todo está revisado."
            : n === 1
              ? "Un asunto espera su revisión."
              : `${numberWord(n, true, "m")} asuntos esperan su revisión.`
        }
        titleClassName="tablet:text-60 lg:text-76 lg:leading-[0.95]"
        lead="Lo que otros no pueden terminar sin usted, en sus etapas."
      />
      <div className="flex min-w-0 flex-col gap-12">
        <div className="flex min-w-0 flex-col gap-8" data-queue>
          {n === 0 ? (
            <p className="m-0 text-muted">
              Cuando un docente envíe un sílabo o alguien le pida una revisión, lo verá aquí.
            </p>
          ) : null}
          <Queue title="Primeros Momentos de admisión" show={moments.length > 0}>
            {moments.map((i) => (
              <Row
                key={i.id}
                href={`/admision/${i.id}`}
                icon="futuro"
                title={i.childName}
                record={`Familia ${i.familyName} · lo escribió ${i.moment!.author}`}
              />
            ))}
          </Queue>
          <Queue title="Sílabos" show={h.syllabi.length > 0}>
            {h.syllabi.map(({ c, b }) => (
              <Row
                key={`${c.id}:${b}`}
                href={`/silabos/${courseSlug(c.id)}?b=${b}`}
                mark={<SubjectIcon area={c.key} size={28} />}
                title={c.name}
                record={`${gradeWords(c.stage, c.grade)} · ${bimesterName(b)}`}
              />
            ))}
          </Queue>
          <Queue title="Horarios en borrador" show={h.drafts.length > 0}>
            {h.drafts.map((s) => (
              <Row
                key={s.id}
                href={`/docente/horario/${s.id}?editar=1`}
                icon="resumen"
                title={formatSection(s.name)}
                record={
                  s.clashes === 0
                    ? "Sin cruces: puede publicarlo"
                    : s.clashes === 1
                      ? "Un cruce por resolver"
                      : `${numberWord(s.clashes, true, "m")} cruces por resolver`
                }
              />
            ))}
          </Queue>
          <Queue title="Conversaciones" show={h.reviews.length + h.waiting.length > 0}>
            {[...h.reviews, ...h.waiting].map((c) => (
              <Row
                key={c.id}
                href={`/docente/mensajes/${c.id}`}
                icon="comunicacion"
                title={c.subject}
                record={`${c.review ? "Le piden una revisión" : "La familia espera respuesta"} · ${c.student} · ${c.section}`}
              />
            ))}
          </Queue>
          <Queue title="Comunicados devueltos" show={h.returned.length > 0}>
            {h.returned.map((a) => (
              <Row
                key={a.id}
                href="/direccion/comunicados"
                icon="envio"
                title={a.title}
                record={`Dirección: ${a.returnNote}`}
              />
            ))}
          </Queue>
        </div>
        <aside
          className="grid min-w-0 grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]"
          aria-label="Lo que falta en sus etapas"
        >
          {h.missing.length ? (
            <section className="flex min-w-0 flex-col gap-3" data-missing-syllabi>
              <h2 className="m-0 text-20 font-semibold">
                Sin sílabo del {bimesterName(h.bimester)}
              </h2>
              <ul className="m-0 grid list-none grid-cols-1 gap-x-12 rounded-panel surface-paper px-4 py-1 tablet:grid-cols-2 tablet:px-6 tablet:py-3">
                {h.missing.map((g) => (
                  <li
                    key={g.key}
                    className="border-t border-line py-3 first:border-0 max-tablet:py-1 tablet:border-0"
                  >
                    <TextLink
                      href={`/silabos?grado=${g.key}#colegio`}
                      className="inline-flex min-h-[44px] items-center font-semibold"
                    >
                      {gradeWords(g.stage, g.grade)}
                    </TextLink>
                    <p className="m-0 text-14 leading-[1.45] max-tablet:hidden">
                      {g.names.join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {h.without.length ? (
            <section className="flex flex-col gap-3" data-missing-timetables>
              <h2 className="m-0 text-20 font-semibold">Sin horario publicado</h2>
              <ul className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6">
                {h.without.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line first:border-0"
                  >
                    <TextLink
                      href={`/docente/horario/${s.id}`}
                      className="inline-flex min-h-[48px] items-center"
                    >
                      {formatSection(s.name)}
                    </TextLink>{" "}
                    <Record>{STAGE_LABEL[s.stage]}</Record>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
      <ModuleGrid items={staffNav(actor.role).slice(1)} />
    </main>
  );
}

function Queue({ title, show, children }: { title: string; show: boolean; children: ReactNode }) {
  if (!show) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 text-20 font-semibold">{title}</h2>
      <ul className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6">
        {children}
      </ul>
    </section>
  );
}

function Row({
  href,
  icon,
  mark,
  title,
  record,
}: {
  href: string;
  icon?: StageIconName;
  mark?: ReactNode;
  title: string;
  record: string;
}) {
  return (
    <li className="border-t border-line first:border-0">
      <Link
        href={href}
        prefetch={false}
        className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-4 py-4 text-night no-underline"
      >
        {mark ?? (icon ? <StageIcon name={icon} stage="host" size={28} /> : <span />)}
        <span className="flex min-w-0 flex-col gap-1">
          <span className="font-voice text-24 leading-[1.15] font-semibold">{title}</span>
          <Record>{record}</Record>
        </span>
        <ArrowCircle />
      </Link>
    </li>
  );
}
