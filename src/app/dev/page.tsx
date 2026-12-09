import Link from "next/link";

import { Button, Eyebrow, Record } from "@/components/ui";
import { AUTH_ERROR_COPY, type AuthErrorCode } from "@/lib/auth/errors";
import { asSystem } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { STAFF, FAMILIES, STUDENT_ACCOUNTS } from "@/seed/data";
import { SEED } from "@/seed";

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
};

interface Area {
  href: string;
  label: string;
}

/** Where each persona can go: every area their role opens, so a demo reaches each screen. */
const STAFF_AREAS: Record<string, Area[]> = {
  tutor: [
    { href: "/docente/captura", label: "Captura" },
    { href: "/docente/revision", label: "Revisión" },
    { href: "/docente/respuestas", label: "Respuestas" },
    { href: "/docente/panel", label: "Mi sección" },
    { href: "/docente/estudiantes", label: "Estudiantes" },
  ],
  teacher: [{ href: "/docente/captura", label: "Captura" }],
  coordinator: [
    { href: "/direccion", label: "Dirección" },
    { href: "/docente/revision", label: "Revisión" },
    { href: "/docente/panel", label: "Secciones" },
  ],
  leadership: [{ href: "/direccion", label: "Dirección" }],
  psychology: [{ href: "/docente/respuestas", label: "Respuestas" }],
  admin: [
    { href: "/admin", label: "Pendientes" },
    { href: "/admin/nomina", label: "Nómina" },
    { href: "/admin/envios", label: "Envíos" },
  ],
};
const GUARDIAN_AREAS: Area[] = [
  { href: "/", label: "Inicio" },
  { href: "/cuenta", label: "Cuenta" },
  { href: "/cuenta/autorizaciones", label: "Autorizaciones" },
];
const STUDENT_AREAS: Area[] = [
  { href: "/estudiante", label: "Escribir" },
  { href: "/estudiante/ventanas", label: "Mis ventanas" },
];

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
    <form action={signInAs} className="flex flex-col gap-2 border-t border-line py-3">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-col">
        <span className="font-medium">{name}</span>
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
  "entregar-ventanas": "Enviar las ventanas aprobadas",
  "recordatorio-jueves": "Recordatorio del jueves a docentes",
  "recordatorio-respuestas": "Recordatorio de respuestas pendientes",
  "informe-direccion": "Informe del lunes a dirección",
  "retencion-audio": "Retención de audios de captura",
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
  const now = (await requestClock()).now();
  const counts = await asSystem("dev.overview", (tx) =>
    tx.one<{ windows: number; outbox: number }>(
      "select (select count(*) from public.windows)::int as windows, (select count(*) from public.outbox)::int as outbox",
    ),
  );
  return (
    <main className="mx-auto flex max-w-[880px] flex-col gap-12 px-6 py-12">
      <div className="flex flex-col gap-2">
        <Eyebrow as="h1">Modo demo · datos ficticios</Eyebrow>
        <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em]">
          Herramientas de demostración.
        </p>
        <Record>
          Ahora: {formatDateTime(now)} · {counts.windows} ventanas · {counts.outbox} mensajes en la
          bandeja
        </Record>
      </div>

      <section id="personas" className="flex flex-col">
        <Eyebrow as="h2">Familias</Eyebrow>
        {refused ? (
          <p role="status" className="m-0 py-3">
            No pudo entrar: {refused}
          </p>
        ) : null}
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
      </section>

      <section className="flex flex-col">
        <Eyebrow as="h2">Personal</Eyebrow>
        {STAFF.map((s) => (
          <Persona
            key={s.key}
            kind="staff"
            id={SEED.staff[s.key]!}
            name={s.displayName}
            detail={ROLE_LABEL[s.role] ?? s.role}
            areas={STAFF_AREAS[s.role] ?? []}
          />
        ))}
      </section>

      <section className="flex flex-col">
        <Eyebrow as="h2">Estudiantes</Eyebrow>
        {STUDENT_ACCOUNTS.map((a) => (
          <Persona
            key={a.student}
            kind="student"
            id={SEED.students[a.student]!}
            name={a.student}
            detail="Global Secondary"
            areas={STUDENT_AREAS}
          />
        ))}
      </section>

      <section id="reloj" className="flex flex-col gap-4">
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
              className="min-h-[48px] rounded-sm border border-night bg-paper px-3"
            />
          </label>
          <Button type="submit" variant="secondary">
            Ir a esa hora
          </Button>
        </form>
        <form action={travelTo}>
          <input type="hidden" name="at" value="" />
          <Button type="submit" variant="text">
            Volver a la hora de la demo
          </Button>
        </form>
      </section>

      <section id="trabajos" className="flex flex-col gap-4">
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
            <div className="flex flex-col">
              <span className="font-medium">{JOB_LABEL[name] ?? name}</span>
              <Record>{name}</Record>
            </div>
            <Button type="submit" variant="secondary" className="shrink-0">
              Ejecutar ahora
            </Button>
          </form>
        ))}
      </section>

      <section className="flex flex-col gap-4">
        <Eyebrow as="h2">Más</Eyebrow>
        <Link className="underline underline-offset-4" href="/dev/outbox">
          Bandeja de mensajes enviados (WhatsApp y correo de prueba)
        </Link>
        <Link className="underline underline-offset-4" href="/dev/galeria">
          Galería de componentes
        </Link>
        <form action={resetDemo}>
          <Button type="submit" variant="secondary">
            Borrar y volver a cargar los datos de la demo
          </Button>
        </form>
      </section>
    </main>
  );
}
