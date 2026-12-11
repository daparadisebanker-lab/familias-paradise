import Link from "next/link";

import { Button, Eyebrow, Page, Record } from "@/components/ui";
import type { Stage } from "@/lib/domain/enums";
import { STAGE_LABEL, STAGES } from "@/lib/domain/enums";
import {
  liveStep,
  liveStudent,
  liveStudents,
  readLiveStateForDev,
  viewLinkFor,
} from "@/lib/demo/live";
import { encodeQr, qrSvgPath } from "@/lib/demo/qr";
import { formatDateTime } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { requireDemo } from "../guard";
import { chooseLiveStudent } from "./actions";
import { Controls } from "./_components/Controls";
import { phoneBase } from "./_components/host";
import { OpenView } from "./_components/OpenView";

export const metadata = { title: "Demostración en vivo" };

const BIG =
  "flex min-h-[72px] w-full items-center justify-center rounded-pill bg-night px-8 text-center text-20 leading-none font-semibold text-on-night no-underline transition-state hover:bg-night-soft active:bg-night-soft";
const LINK = "flex min-h-[44px] items-center underline underline-offset-4";

/**
 * The live demo's entry (v2 §6): choose a student and stage, open the Docente and Familia
 * views (each its own window, each signed in as the right person), or the Familia view on a
 * phone. Demo mode only (the proxy and the /dev layout 404 otherwise). Fictional data only.
 */
export default async function LiveDemoHome() {
  requireDemo();
  const [state, clock, phone] = await Promise.all([
    readLiveStateForDev(),
    requestClock(),
    phoneBase(),
  ]);
  const student = liveStudent(state?.studentId);
  const step = state && student ? liveStep(state, student) : null;
  const [docente, familia] = student
    ? await Promise.all([
        viewLinkFor("docente", student, step?.docente),
        viewLinkFor("familia", student, "/"),
      ])
    : [null, null];
  const phoneUrl = `${phone.base}/dev/en-vivo/telefono`;
  const qr = qrSvgPath(encodeQr(phoneUrl));
  const byStage = STAGES.map((stage: Stage) => ({
    stage,
    students: liveStudents().filter((s) => s.stage === stage),
  }));

  return (
    <Page>
      <main className="flex flex-col gap-16 py-12 lg:gap-24 lg:py-16">
        <header className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Eyebrow as="h1">Modo demo · datos ficticios · demostración en vivo</Eyebrow>
            <p className="m-0 max-w-[20ch] font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-76 lg:leading-[0.95]">
              Docente y familia, en dos pantallas.
            </p>
          </div>
          <p className="m-0 max-w-[60ch] text-muted lg:text-20 lg:leading-[1.4]">
            Elija un estudiante. Abra la vista Docente en esta pantalla y la vista Familia en la
            otra, o en un teléfono. Lo que registra la docente aparece en la familia en menos de un
            segundo; el Momento, solo después de la aprobación y el envío.
          </p>
          <Record>
            Hora de la demo: {formatDateTime(clock.now())}
            {step
              ? step.n > 5
                ? " · guion completo"
                : ` · paso ${step.n} de 5 · ${step.title}`
              : " · elija un estudiante"}
          </Record>
        </header>

        <section aria-labelledby="estudiante" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="estudiante">1 · Estudiante y etapa</span>
          </Eyebrow>
          <p className="m-0 max-w-[60ch] text-muted">
            Elegir deja a ese estudiante y su sección como al inicio del guion (sin tocar el resto
            de la demo).
          </p>
          <div className="grid grid-cols-1 gap-x-8 gap-y-12 lg:grid-cols-3">
            {byStage.map(({ stage, students }) => (
              <div key={stage} className="flex min-w-0 flex-col">
                <h3 className="m-0 pb-2 font-voice text-24 leading-[1.2] font-semibold">
                  {STAGE_LABEL[stage]}
                </h3>
                <ul className="m-0 list-none border-b border-line p-0">
                  {students.map((s) => {
                    const chosen = s.id === student?.id;
                    return (
                      <li key={s.id} className="flex flex-col gap-2 border-t border-line py-4">
                        <div className="flex flex-col gap-1">
                          <span className="text-16 font-semibold">
                            {s.firstName} · {s.sectionName}
                          </span>
                          <Record>
                            Tutoría: {s.tutor.name} · Familia: {s.guardian.name}
                          </Record>
                          {s.note ? <Record>{s.note}</Record> : null}
                        </div>
                        <form action={chooseLiveStudent}>
                          <input type="hidden" name="estudiante" value={s.id} />
                          <input type="hidden" name="volver" value="/dev/en-vivo" />
                          <Button
                            type="submit"
                            variant={chosen ? "text" : "secondary"}
                            className="justify-start"
                            data-choose={s.key}
                          >
                            {chosen ? "Elegido · reiniciar" : `Elegir a ${s.firstName}`}
                          </Button>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="vistas" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="vistas">2 · Abrir las vistas</span>
          </Eyebrow>
          {student && docente && familia ? (
            <>
              <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <OpenView href={docente} name="fp-docente" className={BIG}>
                    Abrir vista Docente
                  </OpenView>
                  <Record>
                    {student.tutor.name} · tutoría de {student.sectionName}
                  </Record>
                </div>
                <div className="flex flex-col gap-2">
                  <OpenView href={familia} name="fp-familia" className={BIG}>
                    Abrir vista Familia
                  </OpenView>
                  <Record>
                    {student.guardian.name} · familia de {student.firstName}
                  </Record>
                </div>
              </div>
              <p className="m-0 max-w-[60ch] text-muted">
                Cada vista tiene su propia sesión, aunque las dos se abran en el mismo navegador.
                Arriba de cada una, la barra de la demo dice el paso y lo que sigue.
              </p>
              <Controls student={student} back="/dev/en-vivo" />
            </>
          ) : (
            <p className="m-0">Elija primero un estudiante.</p>
          )}
        </section>

        <section aria-labelledby="telefono" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="telefono">3 · La vista Familia en un teléfono</span>
          </Eyebrow>
          <div className="flex flex-col gap-6 tablet:flex-row tablet:items-start">
            <svg
              role="img"
              aria-label={`Código QR de ${phoneUrl}`}
              viewBox={`0 0 ${qr.size} ${qr.size}`}
              width={200}
              height={200}
              shapeRendering="crispEdges"
              className="shrink-0 bg-paper"
              data-qr
            >
              <path d={qr.d} className="fill-night" />
            </svg>
            <div className="flex min-w-0 flex-col gap-2">
              <p className="m-0 max-w-[52ch]">
                Escanee el código con el teléfono, conectado a la misma red que esta computadora. Se
                abre la vista Familia de este estudiante.
              </p>
              <Record className="break-all">{phoneUrl}</Record>
              {phone.reachable ? null : (
                <p className="m-0 max-w-[52ch] text-muted">
                  Esta computadora no tiene una dirección de red: el teléfono no podrá abrirla. Use
                  la vista lado a lado.
                </p>
              )}
            </div>
          </div>
        </section>

        <section aria-labelledby="mas" className="flex flex-col gap-4">
          <Eyebrow as="h2">
            <span id="mas">Más</span>
          </Eyebrow>
          <div className="flex flex-col gap-x-8 tablet:flex-row tablet:flex-wrap">
            <Link className={LINK} href="/dev/en-vivo/lado-a-lado" prefetch={false}>
              Una sola pantalla: Docente y Familia lado a lado
            </Link>
            <Link className={LINK} href="/dev/en-vivo/guion" prefetch={false}>
              Guion de 7 minutos (para imprimir)
            </Link>
            <Link className={LINK} href="/dev" prefetch={false}>
              Volver a Modo demo
            </Link>
          </div>
        </section>
      </main>
    </Page>
  );
}
