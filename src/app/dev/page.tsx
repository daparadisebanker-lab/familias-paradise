import Link from "next/link";

import { Button, cn, Eyebrow, Page, Record } from "@/components/ui";
import { SchoolPhoto } from "@/components/ui/SchoolPhoto";
import { PHOTOS } from "@/content/photos";
import { invitationToken } from "@/lib/admission/token";
import { AUTH_ERROR_COPY, type AuthErrorCode } from "@/lib/auth/errors";
import { asSystem } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { decodeTimeTravel, demoStart, requestClock } from "@/lib/request-clock";
import { STAFF, FAMILIES, SECTIONS, STUDENT_ACCOUNTS } from "@/seed/data";
import { allGuardians, SEED } from "@/seed";
import { ADMISSION_VISITS, admissionId } from "@/seed/admission";
import { ASCEND_SCENARIOS } from "@/seed/ascend";
import { MORE_STAFF } from "@/seed/school";

import { JOBS } from "@/lib/jobs";

import { resetDemo, runJobNow, signInAs, travelTo } from "./actions";
import { requireDemo } from "./guard";

export const metadata = { title: "Demo" };

const ROLE_LABEL: Record<string, string> = {
  tutor: "Tutor",
  teacher: "Docente",
  coordinator: "Coordinación",
  leadership: "Dirección",
  psychology: "Psicología",
  admin: "Oficina",
  honest_manager: "Honest · administración",
  kitchen: "Honest · cocina",
  distribution: "Honest · distribución",
};

interface Area {
  href: string;
  label: string;
}

/**
 * The tutors of the six sections beyond the three demo stories: listed after the people a
 * presenter reaches for first (the demo tutors, coordination, leadership, office).
 */
const OTHER_TUTORS = new Set(MORE_STAFF.map((s) => s.key));

/** Where each persona can go: every area their role opens, so a demo reaches each screen. */
const STAFF_AREAS: Record<string, Area[]> = {
  tutor: [
    { href: "/docente", label: "La semana" },
    { href: "/docente/captura", label: "Captura" },
    { href: "/docente/revision", label: "Revisión" },
    { href: "/docente/respuestas", label: "Respuestas" },
    { href: "/docente/panel", label: "Mi sección" },
    { href: "/docente/estudiantes", label: "Estudiantes" },
    { href: "/silabos", label: "Sílabos" },
  ],
  teacher: [
    { href: "/silabos", label: "Sílabos" },
    { href: "/docente", label: "La semana" },
    { href: "/docente/captura", label: "Captura" },
  ],
  coordinator: [
    { href: "/coordinacion", label: "Por revisar" },
    { href: "/silabos", label: "Sílabos" },
    { href: "/direccion", label: "Dirección" },
    { href: "/docente", label: "La semana" },
    { href: "/docente/revision", label: "Revisión" },
    { href: "/docente/panel", label: "Secciones" },
  ],
  leadership: [
    { href: "/direccion", label: "Dirección" },
    { href: "/admision", label: "Admisión" },
  ],
  psychology: [
    { href: "/bienestar", label: "Bienestar" },
    { href: "/docente/respuestas", label: "Respuestas" },
  ],
  admin: [
    { href: "/admin", label: "Pendientes" },
    { href: "/admin/nomina", label: "Nómina" },
    { href: "/admin/envios", label: "Envíos" },
    { href: "/admision", label: "Admisión" },
    { href: "/admin/restricciones", label: "Restricciones" },
  ],
  honest_manager: [
    { href: "/honest", label: "Producción" },
    { href: "/honest/menus", label: "Menús" },
    { href: "/honest/productos", label: "Productos" },
    { href: "/honest/pagos", label: "Pagos" },
    { href: "/honest/entrega", label: "Entrega" },
  ],
  kitchen: [{ href: "/honest", label: "Producción" }],
  distribution: [{ href: "/honest/entrega", label: "Entrega" }],
};
const GUARDIAN_AREAS: Area[] = [
  { href: "/", label: "Inicio" },
  { href: "/almuerzos", label: "Almuerzos" },
  { href: "/cuenta", label: "Cuenta" },
  { href: "/cuenta/autorizaciones", label: "Autorizaciones" },
];
const STUDENT_AREAS: Area[] = [
  { href: "/estudiante", label: "Escribir" },
  { href: "/estudiante/ventanas", label: "Mi hilo" },
  { href: "/estudiante/mapa", label: "Mi Mapa" },
  { href: "/estudiante/ascend", label: "Ascend" },
];

/**
 * «Tres recorridos de Ascend»: the three Paradise Ascend scenarios of the seed, each with its
 * family, its student and its tutor one click away (src/seed/ascend.ts).
 */
function ascendScenarios() {
  const guardians = allGuardians();
  return ASCEND_SCENARIOS.map((sc) => {
    const section = SECTIONS.find((s) => s.students.some((st) => st.key === sc.student))!;
    const guardian = guardians.find((g) =>
      g.children.some((c) => c.student === sc.student && c.verified),
    )!;
    const tutor = STAFF.find((s) => s.key === section.tutor)!;
    const studentId = SEED.students[sc.student]!;
    return { ...sc, section, guardian, tutor, studentId };
  });
}

/** «Honest by Paradise»: the four places of a meal, in order (docs/HONEST.md). */
const HONEST_TOUR = [
  {
    title: "La familia pide y paga",
    text: "Elija a Mateo y el viernes 28: arme su almuerzo, páguelo con el pago simulado o declare una alergia.",
    kind: "guardian",
    id: SEED.guardians.rosa_torres!,
    next: "/almuerzos",
    action: "Entrar como familia",
  },
  {
    title: "La cocina prepara",
    text: "Las porciones y los ingredientes del día, solo de lo pagado, y las etiquetas para imprimir.",
    kind: "staff",
    id: SEED.staff.marco!,
    next: "/honest",
    action: "Entrar como cocina",
  },
  {
    title: "Se entrega cada pedido",
    text: "Busque un pedido por su número, nombre o sección y registre la entrega.",
    kind: "staff",
    id: SEED.staff.elena!,
    next: "/honest/entrega",
    action: "Entrar como entrega",
  },
  {
    title: "La administración organiza",
    text: "Los menús, las recetas con sus alérgenos, los precios, los pagos y las devoluciones.",
    kind: "staff",
    id: SEED.staff.paola!,
    next: "/honest/menus",
    action: "Entrar como administración",
  },
];

/** A student account's first name and section, from the fictional seed. */
function studentInfo(key: string): { name: string; detail: string } {
  for (const section of SECTIONS) {
    const st = section.students.find((s) => s.key === key);
    if (st) return { name: st.first, detail: `${section.name} · Global Secondary` };
  }
  return { name: key, detail: "Global Secondary" };
}

function Persona({
  kind,
  id,
  name,
  detail,
  areas,
}: {
  kind: string;
  id: string;
  name: string;
  detail: string;
  areas: Area[];
}) {
  return (
    <form action={signInAs} className="flex min-w-0 flex-col gap-3 border-t border-line pt-3 pb-6">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-16 leading-[1.3] font-semibold">{name}</span>
        <Record>{detail}</Record>
      </div>
      <div className="flex flex-wrap gap-2">
        {areas.map((a) => (
          <Button key={a.href} type="submit" name="next" value={a.href} variant="secondary">
            {a.label}
          </Button>
        ))}
      </div>
    </form>
  );
}

/** One click to the moments of the demo week (Lima time; week 13 of 2027). */
const MOMENTS = [
  { at: "2027-05-27T10:00", label: "Jueves 10:00 a. m. · captura" },
  { at: "2027-05-28T12:00", label: "Viernes 12:00 m. · revisión" },
  { at: "2027-05-28T16:00", label: "Viernes 4:00 p. m. · envío" },
  { at: "2027-05-29T09:00", label: "Sábado 9:00 a. m. · respuestas" },
  { at: "2027-05-31T07:00", label: "Lunes 7:00 a. m. · informe" },
];

/** Plain-language names for the scheduled jobs (src/lib/jobs). */
const JOB_LABEL: Record<string, string> = {
  "entregar-ventanas": "Enviar los Momentos aprobados",
  "recordatorio-jueves": "Recordatorio del jueves a docentes",
  "recordatorio-respuestas": "Recordatorio de respuestas pendientes",
  "informe-direccion": "Informe del lunes a dirección",
  "retencion-audio": "Retención de audios de captura",
  "retencion-admision": "Borrar visitas de admisión vencidas",
  "redactar-capturas": "Redactar capturas pendientes",
};

/** Demo mode home: persona switcher, time travel, outbox, gallery, reset. Fictional data only. */
export default async function DevHome({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  requireDemo();
  const query = await searchParams;
  const ranJob = typeof query.trabajo === "string" ? query.trabajo : null;
  const ranStatus = typeof query.resultado === "string" ? query.resultado : null;
  const refused =
    typeof query.no_entra === "string" && Object.hasOwn(AUTH_ERROR_COPY, query.no_entra)
      ? AUTH_ERROR_COPY[query.no_entra as AuthErrorCode]
      : null;
  // Before the first sign-in on the hosted demo, say the time the visitor will start at.
  const now = (decodeTimeTravel((await demoStart()) ?? undefined) ?? (await requestClock())).now();
  const counts = await asSystem("dev.overview", (tx) =>
    tx.one<{ windows: number; outbox: number }>(
      "select (select count(*) from public.windows)::int as windows, (select count(*) from public.outbox)::int as outbox",
    ),
  );
  const group = "grid min-w-0 grid-cols-1 gap-x-8 tablet:grid-cols-2 lg:grid-cols-3";
  return (
    <Page>
      <main className="flex flex-col gap-16 py-12 lg:gap-24 lg:py-16">
        <Link
          href="/dev/en-vivo"
          prefetch={false}
          data-live-entry
          className="flex min-h-[56px] items-center justify-between gap-4 rounded-pill bg-night px-6 text-16 font-semibold text-on-night no-underline transition-state hover:bg-night-soft"
        >
          <span>Demostración en vivo: Docente y Familia en dos pantallas</span>
          <span aria-hidden="true">→</span>
        </Link>
        <header className="grid grid-cols-1 gap-8 tablet:grid-cols-[minmax(0,1fr)_minmax(0,280px)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
          <div className="flex min-w-0 flex-col gap-8 tablet:justify-between">
            <div className="flex flex-col gap-3">
              <Eyebrow as="h1">Modo demo · datos ficticios</Eyebrow>
              <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-76 lg:leading-[0.95] lg:tracking-[-0.03em]">
                Entrar a la demostración.
              </p>
            </div>
            <div className="flex max-w-[40rem] flex-col gap-2 border-t border-line pt-3">
              <p className="m-0 text-muted">
                Elija una persona y un lugar para entrar como ella. Todos los datos son ficticios.
              </p>
              <Record>
                Ahora: {formatDateTime(now)} · {counts.windows} Momentos · {counts.outbox} mensajes
                en la bandeja
              </Record>
            </div>
          </div>
          {/* The school the demo is about: its photo is real; the demo's people are fictional. */}
          <SchoolPhoto
            photo={PHOTOS.F07}
            ratio="3/2"
            sizes="(min-width: 1440px) 460px, (min-width: 1024px) 38vw, (min-width: 600px) 280px, calc(100vw - 48px)"
            eager
          />
        </header>

        <section id="honest" className="flex scroll-mt-6 flex-col gap-4">
          <Eyebrow as="h2">Honest by Paradise · almuerzos y refrigerios</Eyebrow>
          <ol className="m-0 grid min-w-0 list-none grid-cols-1 gap-x-8 p-0 tablet:grid-cols-2 lg:grid-cols-4">
            {HONEST_TOUR.map((t, i) => (
              <li key={t.next} className="flex min-w-0 border-t border-line pt-3 pb-6">
                <form action={signInAs} className="flex min-w-0 flex-1 flex-col gap-3">
                  <input type="hidden" name="kind" value={t.kind} />
                  <input type="hidden" name="id" value={t.id} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-16 leading-[1.3] font-semibold">
                      {i + 1}. {t.title}
                    </span>
                    <span className="text-14 text-muted">{t.text}</span>
                  </div>
                  <Button type="submit" name="next" value={t.next} variant="secondary">
                    {t.action}
                  </Button>
                </form>
              </li>
            ))}
          </ol>
          <p className="m-0 text-14 text-muted">
            Para cambiar de persona, vuelva a esta página. El pago es simulado: no se cobra dinero.
          </p>
        </section>

        <div id="personas" className="flex flex-col gap-12 lg:gap-16">
          <section className="flex flex-col gap-4">
            <Eyebrow as="h2">Familias</Eyebrow>
            {refused ? (
              <p role="status" className="m-0 py-3">
                No pudo entrar: {refused}
              </p>
            ) : null}
            <div className={group}>
              {FAMILIES.map((g) => (
                <Persona
                  key={g.key}
                  kind="guardian"
                  id={SEED.guardians[g.key]!}
                  name={g.fullName}
                  areas={GUARDIAN_AREAS}
                  detail={`${g.children.map((c) => c.student).join(", ")}${g.children.some((c) => !c.verified) ? " · sin verificar" : ""}${g.withhold?.length ? ` · sin consentimiento: ${g.withhold.join(", ")}` : ""}`}
                />
              ))}
            </div>
          </section>

          <section id="visitas" className="flex flex-col gap-4">
            <Eyebrow as="h2">Familias que visitan el colegio</Eyebrow>
            <ul className={cn(group, "m-0 list-none p-0")}>
              {ADMISSION_VISITS.map((v) => (
                <li key={v.key} className="flex flex-col gap-1 border-t border-line pt-3 pb-6">
                  <Link
                    href={`/invitacion/${invitationToken(admissionId(v.key), 1)}`}
                    prefetch={false}
                    className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4"
                  >
                    La invitación de {v.child}
                  </Link>
                  <Record>
                    {v.moment?.approvedBy
                      ? "Con su primer Momento"
                      : v.visited
                        ? "Ya vino"
                        : v.words
                          ? "Visita confirmada"
                          : "Por confirmar"}
                  </Record>
                </li>
              ))}
            </ul>
          </section>

          {[
            { title: "Personal", people: STAFF.filter((s) => !OTHER_TUTORS.has(s.key)) },
            {
              title: "Tutores de las otras secciones",
              people: STAFF.filter((s) => OTHER_TUTORS.has(s.key)),
            },
          ].map((g) => (
            <section key={g.title} className="flex flex-col gap-4">
              <Eyebrow as="h2">{g.title}</Eyebrow>
              <div className={group}>
                {g.people.map((s) => (
                  <Persona
                    key={s.key}
                    kind="staff"
                    id={SEED.staff[s.key]!}
                    name={s.displayName}
                    detail={ROLE_LABEL[s.role] ?? s.role}
                    areas={STAFF_AREAS[s.role] ?? []}
                  />
                ))}
              </div>
            </section>
          ))}

          <section className="flex flex-col gap-4">
            <Eyebrow as="h2">Estudiantes</Eyebrow>
            <div className={group}>
              {STUDENT_ACCOUNTS.map((a) => {
                const info = studentInfo(a.student);
                return (
                  <Persona
                    key={a.student}
                    kind="student"
                    id={SEED.students[a.student]!}
                    name={info.name}
                    detail={info.detail}
                    areas={STUDENT_AREAS}
                  />
                );
              })}
            </div>
          </section>

          <section id="ascend" className="flex flex-col gap-4">
            <Eyebrow as="h2">Tres recorridos de Ascend</Eyebrow>
            <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-8 p-0 lg:grid-cols-3">
              {ascendScenarios().map((sc) => (
                <li key={sc.key} className="flex min-w-0 flex-col gap-2 border-t border-night pt-3">
                  <h3 className="m-0 font-voice text-24 leading-[1.2] font-semibold">{sc.title}</h3>
                  <p className="m-0 text-muted">{sc.line}</p>
                  <Persona
                    kind="guardian"
                    id={SEED.guardians[sc.guardian.key]!}
                    name={sc.guardian.fullName}
                    detail={`Familia de ${sc.title.split(" · ")[0]}`}
                    areas={[
                      { href: `/ascend/${sc.studentId}`, label: "Ascend" },
                      { href: `/hilo/${sc.studentId}`, label: "Hilo" },
                    ]}
                  />
                  <Persona
                    kind="student"
                    id={sc.studentId}
                    name={sc.title.split(" · ")[0]!}
                    detail="Estudiante"
                    areas={[{ href: "/estudiante/ascend", label: "Ascend" }]}
                  />
                  <Persona
                    kind="staff"
                    id={SEED.staff[sc.tutor.key]!}
                    name={sc.tutor.displayName}
                    detail={`Tutoría de ${sc.section.name}`}
                    areas={[
                      { href: `/docente/estudiante/${sc.studentId}`, label: "Su página" },
                      {
                        href: `/docente/ascend?seccion=${SEED.sections[sc.section.key] ?? ""}`,
                        label: "Sección",
                      },
                    ]}
                  />
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-16 lg:grid-cols-2">
          <section id="reloj" className="flex min-w-0 flex-col gap-4">
            <Eyebrow as="h2">Viajar en el tiempo</Eyebrow>
            <div className="flex flex-wrap gap-2">
              {MOMENTS.map((m) => (
                <form key={m.at} action={travelTo}>
                  <input type="hidden" name="at" value={m.at} />
                  <Button type="submit" variant="secondary">
                    {m.label}
                  </Button>
                </form>
              ))}
            </div>
            <form action={travelTo} className="flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1 text-14 font-medium">
                Hora de Lima
                <input
                  type="datetime-local"
                  name="at"
                  className="min-h-[48px] rounded-block border border-edge bg-paper px-3 surface-well"
                />
              </label>
              <Button type="submit" variant="secondary">
                Ir a esa hora
              </Button>
            </form>
            <form action={travelTo}>
              <input type="hidden" name="at" value="" />
              <Button type="submit" variant="text" className="justify-start">
                Volver a la hora de la demo
              </Button>
            </form>
          </section>

          <section id="trabajos" className="flex min-w-0 flex-col gap-4">
            <Eyebrow as="h2">Trabajos programados</Eyebrow>
            <Record>Se ejecutan a la hora de la demo de este navegador.</Record>
            {ranJob ? (
              <p role="status" className="m-0">
                {JOB_LABEL[ranJob] ?? ranJob}:{" "}
                {ranStatus === "succeeded"
                  ? "terminado."
                  : ranStatus === "skipped"
                    ? "ya se había ejecutado para este momento."
                    : "falló. Revise el registro del servidor."}
              </p>
            ) : null}
            {Object.keys(JOBS).map((name) => (
              <form
                key={name}
                action={runJobNow}
                className="flex items-center justify-between gap-4 border-t border-line py-3"
              >
                <input type="hidden" name="job" value={name} />
                <div className="flex min-w-0 flex-col">
                  <span className="font-medium">{JOB_LABEL[name] ?? name}</span>
                  <Record className="break-all">{name}</Record>
                </div>
                <Button type="submit" variant="secondary" className="shrink-0">
                  Ejecutar ahora
                </Button>
              </form>
            ))}
          </section>
        </div>

        <section className="flex flex-col gap-4">
          <Eyebrow as="h2">Más</Eyebrow>
          <div className="flex flex-col gap-x-8 tablet:flex-row tablet:flex-wrap tablet:items-center">
            <Link
              className="flex min-h-[44px] items-center underline underline-offset-4"
              href="/dev/outbox"
            >
              Bandeja de mensajes enviados (WhatsApp y correo de prueba)
            </Link>
            <Link
              className="flex min-h-[44px] items-center underline underline-offset-4"
              href="/dev/galeria"
            >
              Galería de componentes
            </Link>
            <Link
              className="flex min-h-[44px] items-center underline underline-offset-4"
              href="/dev/galeria/figuras"
            >
              Figuras: el hilo, el telar, la tela
            </Link>
            <Link
              className="flex min-h-[44px] items-center underline underline-offset-4"
              href="/dev/galeria/calendario"
            >
              Calendario: fechas y fuentes
            </Link>
            <Link
              className="flex min-h-[44px] items-center underline underline-offset-4"
              href="/dev/galeria/espacios"
            >
              Espacios de la familia: paneles y estados
            </Link>
          </div>
          <form action={resetDemo}>
            <Button type="submit" variant="secondary">
              Borrar y volver a cargar los datos de la demo
            </Button>
          </form>
        </section>
      </main>
    </Page>
  );
}
