import { EmptyState, Eyebrow, Record } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, formatSection } from "@/lib/format";
import { authorsOfMySections, CLASS_CODE } from "@/lib/student/class-codes";
import { openTalkRequests } from "@/lib/student/talk";

import { CodeIssuer, MarkSeen } from "./CodeIssuer";

export const metadata = { title: "Estudiantes que escriben" };

/**
 * Tutor tools for Global Secondary authorship (D-07): who asked to talk, and one-time
 * class codes for Thursday's tutor time (E9-04). Only the sections the actor tutors.
 */
export default async function TutorStudentsPage() {
  const actor = await requireStaff(AREA_ROLES.docente);
  const [students, requests] = await Promise.all([
    authorsOfMySections(actor),
    openTalkRequests(actor),
  ]);

  return (
    <main className="flex flex-col gap-12 px-6 py-12 lg:px-12">
      <header className="flex flex-col gap-4">
        <Eyebrow as="h1">Tutoría · Global Secondary</Eyebrow>
        <p className="m-0 max-w-[24ch] font-voice text-48 leading-[1.05] font-semibold tracking-[-0.02em]">
          Sus estudiantes escriben su semana.
        </p>
        <p className="m-0 max-w-[60ch] text-muted">
          En la tutoría del jueves, cada estudiante entra con un código que usted le da aquí. Lo que
          escriben llega a su revisión del viernes como cualquier otra ventana.
        </p>
      </header>

      <section aria-labelledby="hablar" className="flex flex-col gap-4">
        <Eyebrow as="h2">
          <span id="hablar">Quieren hablar</span>
        </Eyebrow>
        {requests.length === 0 ? (
          <p className="m-0">Nadie ha pedido hablar.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {requests.map((r) => (
              <li
                key={r.id}
                className="grid grid-cols-1 gap-3 border-t border-line py-4 md:grid-cols-[1fr_auto] md:items-center"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-medium">
                    {r.name} <span className="font-normal text-muted">· {r.section}</span>
                  </span>
                  <Record>Lo pidió el {formatDateTime(r.created_at)}</Record>
                </div>
                <MarkSeen requestId={r.id} name={r.name} />
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 max-w-[60ch] text-14 text-muted">
          El pedido no trae texto. Búsquele en persona. Si lo que escucha es delicado, acuda al área
          de psicología.
        </p>
      </section>

      <section aria-labelledby="codigos" className="flex flex-col gap-4">
        <Eyebrow as="h2">
          <span id="codigos">Códigos para entrar</span>
        </Eyebrow>
        {students.length === 0 ? (
          <EmptyState title="No tiene estudiantes de Global Secondary con cuenta.">
            Los estudiantes de las secciones que usted tutora aparecen aquí cuando la oficina activa
            su cuenta.
          </EmptyState>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {students.map((s) => (
              <li
                key={s.id}
                className="grid grid-cols-1 gap-3 border-t border-line py-4 md:grid-cols-[1fr_auto] md:items-start"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-medium">
                    {s.name}{" "}
                    <span className="font-normal text-muted">· {formatSection(s.section)}</span>
                  </span>
                  <Record>
                    {s.lastIssued
                      ? `Último código: ${formatDateTime(s.lastIssued)}`
                      : "Aún sin código"}
                  </Record>
                </div>
                <CodeIssuer studentId={s.id} name={s.name} />
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 max-w-[60ch] text-14 text-muted">
          Cada código sirve una vez y vence en {CLASS_CODE.ttlMinutes} minutos. Dar uno nuevo anula
          el anterior. La sesión del estudiante dura {CLASS_CODE.sessionHours} horas. El estudiante
          lo escribe en la página «/clase».
        </p>
      </section>
    </main>
  );
}
