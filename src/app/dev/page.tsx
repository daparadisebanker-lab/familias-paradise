import Link from "next/link";

import { Button, Eyebrow, Record } from "@/components/ui";
import { asSystem } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { STAFF, FAMILIES, STUDENT_ACCOUNTS } from "@/seed/data";
import { SEED } from "@/seed";

import { resetDemo, signInAs, travelTo } from "./actions";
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

function Persona({
  kind,
  id,
  name,
  detail,
}: {
  kind: string;
  id: string;
  name: string;
  detail: string;
}) {
  return (
    <form
      action={signInAs}
      className="flex items-center justify-between gap-4 border-t border-line py-3"
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-col">
        <span className="font-medium">{name}</span>
        <Record>{detail}</Record>
      </div>
      <Button type="submit" variant="secondary" className="shrink-0">
        Entrar como
      </Button>
    </form>
  );
}

/** Demo mode home: persona switcher, time travel, outbox, gallery, reset. Fictional data only. */
export default async function DevHome() {
  requireDemo();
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

      <section className="flex flex-col">
        <Eyebrow as="h2">Familias</Eyebrow>
        {FAMILIES.map((g) => (
          <Persona
            key={g.key}
            kind="guardian"
            id={SEED.guardians[g.key]!}
            name={g.fullName}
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
          />
        ))}
      </section>

      <section className="flex flex-col gap-4">
        <Eyebrow as="h2">Viajar en el tiempo</Eyebrow>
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
