import { StaffPageHead } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { Figure, Steps } from "@/components/viz";
import { mySections } from "@/lib/academics/attendance";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, formatSection, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { loadAuthorWeek } from "@/lib/review/figures";
import { authorsOfMySections, CLASS_CODE } from "@/lib/student/class-codes";
import { openTalkRequests } from "@/lib/student/talk";

import { CodeIssuer, MarkSeen } from "./CodeIssuer";

export const metadata = { title: "Estudiantes que escriben" };

/**
 * Tutor tools for Global Secondary authorship (D-07): who asked to talk, and one-time
 * class codes for Thursday's tutor time (E9-04). Only the sections the actor tutors. A tutor
 * of one Global Secondary section works inside that section's frame.
 */
export default async function TutorStudentsPage() {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const [students, requests, steps, sections] = await Promise.all([
    authorsOfMySections(actor),
    openTalkRequests(actor),
    loadAuthorWeek(actor, now),
    mySections(actor),
  ]);
  const gs = sections.filter((s) => s.tutor && s.stage === "global_secondary");
  const own = gs.length === 1 ? gs[0]! : null;

  const figure =
    steps && students.length > 0 ? (
      <Figure
        className="max-w-[720px]"
        eyebrow="Esta semana en tutoría"
        caption={`De ${students.length === 1 ? "su estudiante" : `sus ${numberWord(students.length)} estudiantes`} con cuenta: cuántos entraron con un código, escribieron, lo enviaron a tutoría y tienen su Momento aprobado. Solo cuentas.`}
        source="Códigos y textos de la semana en curso"
      >
        <Steps
          steps={steps}
          of={students.length}
          unit={{ one: "estudiante", other: "estudiantes" }}
          label="La semana de sus estudiantes, paso a paso"
        />
      </Figure>
    ) : null;

  const work = (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-start xl:gap-x-16">
      <section
        aria-labelledby="hablar"
        className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-1"
      >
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
                className="grid grid-cols-1 gap-3 border-t border-line py-4 md:grid-cols-[1fr_auto] md:items-center lg:grid-cols-1"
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

      <section
        aria-labelledby="codigos"
        className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1"
      >
        <Eyebrow as="h2">
          <span id="codigos">Códigos para entrar</span>
        </Eyebrow>
        {students.length === 0 ? (
          <EmptyState title="No tiene estudiantes de Global Secondary con cuenta.">
            Los estudiantes de las secciones que usted tutora aparecen aquí cuando la oficina activa
            su cuenta.
          </EmptyState>
        ) : (
          <ul className="m-0 grid list-none border-b border-line p-0 md:grid-cols-2 md:gap-x-8">
            {students.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 border-t border-line py-4">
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
    </div>
  );

  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="estudiante"
        eyebrow="Tutoría · Global Secondary"
        title="Sus estudiantes escriben su semana."
        titleClassName="max-w-[24ch]"
        lead="En la tutoría del jueves, cada estudiante entra con un código que usted le da aquí. Lo que escriben llega a su revisión del viernes como cualquier otro Momento."
        meet={{
          icon: "momento",
          words: "La familia lo recibe como el Momento del viernes, solo con su aprobación",
          stage: "global_secondary",
        }}
      />
      {own ? (
        <SectionFrame
          stage={own.stage}
          section={own.name}
          role="tutor"
          detail="Tutoría del jueves"
          counts={[
            { icon: "estudiante", text: `${students.length} con cuenta` },
            {
              icon: "comunicacion",
              text:
                requests.length === 0
                  ? "Nadie pidió hablar"
                  : `${requests.length} ${requests.length === 1 ? "quiere" : "quieren"} hablar`,
            },
          ]}
        >
          {figure}
          {work}
        </SectionFrame>
      ) : (
        <>
          {figure}
          {work}
        </>
      )}
    </main>
  );
}
