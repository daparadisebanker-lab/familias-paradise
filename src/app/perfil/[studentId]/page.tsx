import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import {
  Block,
  CallList,
  CourseRows,
  PANEL,
  PartValue,
  Provenance,
} from "@/components/perfil/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { StageScope } from "@/components/stage";
import { ButtonLink, Record, TextLink, cn } from "@/components/ui";
import { Initials, initialsOf } from "@/components/vivo/parts";
import { loadAttendanceMonth } from "@/lib/academics/attendance";
import { attendanceSentences } from "@/lib/academics/figures";
import { loadLearning } from "@/lib/academics/learning";
import { GRADING_SCALE } from "@/lib/academics/scale";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { ageOn, formatAge, formatDate, limaDateKey } from "@/lib/format";
import { PART_TITLE, phoneWords, type Part } from "@/lib/profile/model";
import {
  current,
  loadStaffProfile,
  ofPart,
  proposed,
  type Adult,
  type StaffProfile,
} from "@/lib/profile/store";
import { requestClock } from "@/lib/request-clock";
import { loadTimetable } from "@/lib/timetable/store";

export const metadata = { title: staffTitle("Perfil") };

const LINK = "inline-flex min-h-[44px] items-center";
const noon = (day: string) => new Date(`${day}T12:00:00-05:00`);

/**
 * SW-09, 10, 12 to 15 · one student, whole. Who they are first; then their courses and their
 * life at school; the people around them beside it. What a person may not read is not there,
 * and the page does not say so: the database decides (migration 1007).
 */
export default async function ProfilePage({ params }: { params: Promise<{ studentId: string }> }) {
  const actor = await requireStaff(AREA_ROLES.perfil);
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const profile = await loadStaffProfile(actor, id.data);
  if (!profile) notFound();
  const { student: st, adults, records, mine } = profile;
  const office = actor.role === "admin";
  const [learning, attendance, timetable] = await Promise.all([
    mine ? loadLearning(actor, st.id, today) : null,
    mine ? loadAttendanceMonth(actor, st.id, today.slice(0, 7), today) : null,
    loadTimetable(actor, st.sectionId, now),
  ]);
  const teachers = teacherLines(st.tutor, timetable?.blocks ?? []);
  const people = adults.filter((a) => a.verified || office);
  // The office reads whom to call once, with who gave it, under «Administración».
  const calls = office ? [] : ofPart(records, "emergencia");
  const households = [...new Set(calls.map((c) => c.household))].sort();
  const nav: [string, string][] = [
    ...(learning ? ([["cursos", "Cursos"]] as [string, string][]) : []),
    ...(mine ? ([["vida", "Vida escolar"]] as [string, string][]) : []),
    ["familia", "Familia"],
    ["equipo", "Quiénes le acompañan"],
    ...(office ? ([["administracion", "Administración"]] as [string, string][]) : []),
  ];
  const writeTo = mine ? people.find((p) => p.verified) : undefined;

  return (
    <main className={cn("flex flex-col gap-8 pt-6 pb-16 lg:pt-8", STAFF_GUTTER)}>
      <TextLink href={`/perfil?seccion=${st.sectionId}`} className={cn(LINK, "self-start")}>
        Estudiantes de {st.sectionName}
      </TextLink>
      <StageScope stage={st.stage} variant="personal">
        <header className="fp-threshold flex flex-col gap-6 px-4 py-8 tablet:flex-row tablet:items-center tablet:gap-8 tablet:px-8 lg:py-12">
          <span
            aria-hidden="true"
            className="flex size-[80px] shrink-0 items-center justify-center rounded-block surface-night font-voice text-38 font-semibold text-ground lg:size-[96px]"
          >
            {initialsOf(st.shortName)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="m-0 type-record text-12">
              {st.sectionName} · {STAGE_LABEL[st.stage]}
            </p>
            <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] lg:text-76">
              {st.firstName} {st.lastName}
            </h1>
            {st.birthDate ? (
              <p className="m-0">
                {formatAge(ageOn(st.birthDate, now))} · nació el {formatDate(noon(st.birthDate))}
              </p>
            ) : null}
          </div>
          {writeTo ? (
            <ButtonLink
              href={`/docente/mensajes/nuevo?familia=${st.id}:${writeTo.id}`}
              className="shrink-0 tablet:w-auto"
            >
              Escribir a su familia
            </ButtonLink>
          ) : null}
        </header>
      </StageScope>

      <nav aria-label="Partes del perfil">
        <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 p-0">
          {nav.map(([k, words]) => (
            <li key={k}>
              <a
                href={`#${k}`}
                className={cn(LINK, "text-[15px] font-medium underline-offset-4 hover:underline")}
              >
                {words}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <StageScope
        stage={st.stage}
        variant="personal"
        className={cn(
          "grid grid-cols-1 items-start gap-12",
          mine && "lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]",
        )}
      >
        {mine ? (
          <div className="flex min-w-0 flex-col gap-12">
            {learning ? (
              <Block
                id="cursos"
                title="Cursos"
                lead={`${GRADING_SCALE.staffLabel}: ${[...GRADING_SCALE.levels]
                  .reverse()
                  .map((l) => `${l.value}, ${l.name.toLowerCase()}`)
                  .join("; ")}. Abra un curso para leer la evidencia.`}
              >
                <CourseRows view={learning} name={st.firstName} />
                <TextLink
                  href={`/docente/aprendizajes?seccion=${st.sectionId}&estudiante=${st.id}`}
                  className={cn(LINK, "self-start")}
                >
                  Registrar una evidencia
                </TextLink>
              </Block>
            ) : null}
            <Block id="vida" title="Vida escolar">
              <ul className={cn(PANEL, "m-0 list-none")}>
                <LifeLine title="Asistencia de este mes" href="/docente/asistencia" words="Abrir">
                  {attendance ? attendanceSentences(attendance.counts).join(" ") : null}
                </LifeLine>
                <LifeLine
                  title="Sus Momentos"
                  href={`/docente/estudiante/${st.id}`}
                  words="Ver su año"
                >
                  Lo que llegó a su familia cada viernes y lo que su familia respondió.
                </LifeLine>
                <LifeLine
                  title="Su horario"
                  href={`/docente/horario/${st.sectionId}`}
                  words="Ver la semana"
                >
                  {timetable
                    ? `El horario de ${st.sectionName}, en uso.`
                    : "Todavía no está publicado."}
                </LifeLine>
              </ul>
            </Block>
          </div>
        ) : null}

        <div className={cn("grid min-w-0 gap-12", !mine && "lg:grid-cols-2")}>
          <Block id="familia" title="Familia">
            {profile.readsCalls || people.length ? null : (
              <p className="m-0 text-muted">La tutoría y la oficina hablan con su familia.</p>
            )}
            {households.map((h) => {
              const rs = ofPart(records, "emergencia", h);
              const now = current(rs);
              const next = proposed(rs);
              return (
                <div key={h} className={cn(PANEL, "flex flex-col gap-2 py-4")} data-call={h}>
                  <h3 className="m-0 text-16 font-semibold">
                    A quién llamar{households.length > 1 ? `, hogar ${h}` : ""}
                  </h3>
                  <CallList people={(next ?? now)!.data.people} />
                  {next ? (
                    <Record>La familia lo acaba de dar; la oficina todavía no lo revisa.</Record>
                  ) : (
                    <Provenance record={now!} />
                  )}
                </div>
              );
            })}
            {/* Said only to whoever reads it: for anyone else, silence would be a false alarm. */}
            {!office && calls.length === 0 && profile.readsCalls ? (
              <p
                className="m-0 rounded-block bg-alert-bg p-4 text-14 text-alert-ink"
                data-nobody-to-call
              >
                Todavía no hay a quién llamar en una emergencia. La familia puede darlo desde su
                cuenta.
              </p>
            ) : null}
            {people.length ? (
              <Homes adults={people} office={office} mine={mine} studentId={st.id} />
            ) : null}
          </Block>
          <Block id="equipo" title="Quiénes le acompañan">
            <ul className={cn(PANEL, "m-0 list-none")}>
              {teachers.map((t) => (
                <Teacher key={t.name} name={t.name} what={t.courses.join(", ")} />
              ))}
              {teachers.length === 0 ? (
                <li className="py-3 text-muted">
                  Aparecen cuando la sección tiene tutoría y un horario publicado.
                </li>
              ) : null}
            </ul>
          </Block>
        </div>
      </StageScope>

      {office ? <Administration profile={profile} /> : null}
    </main>
  );
}

/** The tutor first, then each teacher of the timetable once, with their courses. */
function teacherLines(
  tutor: string | null,
  blocks: readonly { teacher: string | null; title: string }[],
) {
  const by = new Map<string, Set<string>>();
  if (tutor) by.set(tutor, new Set(["Tutoría"]));
  for (const b of blocks)
    if (b.teacher) by.set(b.teacher, (by.get(b.teacher) ?? new Set()).add(b.title));
  return [...by].map(([name, courses]) => ({ name, courses: [...courses] }));
}

function Teacher({ name, what }: { name: string; what: string }) {
  return (
    <li className="flex items-center gap-4 border-t border-line py-3 first:border-0">
      <Initials name={name} />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{name}</span>
        <Record>{what}</Record>
      </span>
    </li>
  );
}

function LifeLine({
  title,
  href,
  words,
  children,
}: {
  title: string;
  href: string;
  words: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line py-4 first:border-0">
      <span className="flex min-w-0 flex-1 basis-[240px] flex-col gap-1">
        <span className="font-semibold">{title}</span>
        <span className="text-14">{children}</span>
      </span>
      <TextLink href={href} prefetch={false} className={LINK}>
        {words}
        <span className="sr-only">: {title}</span>
      </TextLink>
    </li>
  );
}

/** The family is its people and homes, not a surname. */
function Homes({
  adults,
  office,
  mine,
  studentId,
}: {
  adults: Adult[];
  office: boolean;
  mine: boolean;
  studentId: string;
}) {
  const homes = [...new Set(adults.map((a) => a.household))];
  return homes.map((h) => (
    <div key={h} className={cn(PANEL, "flex flex-col py-4")} data-home={h}>
      <h3 className="m-0 text-16 font-semibold">
        {homes.length > 1 ? `Su familia, hogar ${h}` : "Su familia"}
      </h3>
      <ul className="m-0 list-none p-0">
        {adults
          .filter((a) => a.household === h)
          .map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3 first:border-0"
            >
              <Initials name={a.name} />
              <span className="flex min-w-0 flex-1 basis-[140px] flex-col">
                <span className="font-medium">{a.name}</span>
                <Record>
                  {[
                    a.relationship,
                    a.verified ? null : "vínculo por verificar",
                    office && a.phone ? phoneWords(a.phone) : null,
                    office ? a.email : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Record>
              </span>
              {mine && a.verified ? (
                <TextLink
                  href={`/docente/mensajes/nuevo?familia=${studentId}:${a.id}`}
                  prefetch={false}
                  aria-label={`Escribir a ${a.name}`}
                  className={LINK}
                >
                  Escribir
                </TextLink>
              ) : null}
            </li>
          ))}
      </ul>
    </div>
  ));
}

/** The office's part: identity, homes, contacts and who pays, each with its history. */
function Administration({ profile: { student: st, adults, records } }: { profile: StaffProfile }) {
  const homes = [...new Set(adults.map((a) => a.household))].sort();
  const parts: { part: Part; h: number }[] = [
    { part: "identidad", h: 0 },
    ...homes.flatMap((h) => [
      { part: "hogar" as const, h },
      { part: "emergencia" as const, h },
    ]),
    { part: "pago", h: 0 },
  ];
  return (
    <Block
      id="administracion"
      title="Administración"
      lead="Solo la oficina lee esta parte. Cada valor dice quién lo dio y cuándo."
    >
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 tablet:grid-cols-2">
        {parts.map(({ part, h }) => {
          const rs = ofPart(records, part, h);
          const now = current(rs);
          const next = proposed(rs);
          const before = rs.filter((r) => r.status === "reemplazado");
          const title = `${part === "hogar" ? "Casa" : PART_TITLE[part]}${h && homes.length > 1 ? `, hogar ${h}` : ""}`;
          return (
            <li
              key={`${part}-${h}`}
              className={cn(PANEL, "flex min-w-0 flex-col gap-3 py-4")}
              data-part={`${part}-${h}`}
            >
              <h3 className="m-0 text-16 font-semibold">{title}</h3>
              {now ? (
                <>
                  <PartValue record={now} people={adults} />
                  <Provenance record={now} />
                </>
              ) : (
                <p className="m-0 text-muted">Falta.</p>
              )}
              {next ? (
                <p className="m-0 rounded-block bg-ground p-3 text-14">
                  La familia dio un cambio. <TextLink href="/admin/datos">Revisarlo</TextLink>
                </p>
              ) : null}
              {before.length ? (
                <details>
                  <summary className="flex min-h-[44px] cursor-pointer items-center text-14 font-medium underline underline-offset-4">
                    Lo de antes
                  </summary>
                  <ul className="m-0 flex list-none flex-col gap-4 p-0 pt-2">
                    {before.map((r) => (
                      <li key={r.id} className="flex flex-col gap-1">
                        <PartValue record={r} people={adults} />
                        <Provenance record={r} />
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <TextLink
                href={`/perfil/${st.id}/${part}${h ? `?hogar=${h}` : ""}`}
                aria-label={`${now ? "Corregir" : "Registrar"}: ${title}`}
                className={cn(LINK, "mt-auto self-start")}
              >
                {now ? "Corregir" : "Registrar"}
              </TextLink>
            </li>
          );
        })}
      </ul>
    </Block>
  );
}
