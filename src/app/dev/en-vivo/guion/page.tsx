import { Eyebrow, Page, Record } from "@/components/ui";

import { requireDemo } from "../../guard";
import { CHECKLIST, DO_NOT_CLAIM, FALLBACK, MINUTES, RUN_OF_SHOW_TITLE } from "./script";

export const metadata = { title: "Guion · demostración en vivo" };

function List({ items }: { items: string[] }) {
  return (
    <ul className="m-0 flex list-disc flex-col gap-1 pl-4">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

/** The run-of-show, printable on one or two sheets (docs/RUN_OF_SHOW.md). Demo mode only. */
export default function RunOfShow() {
  requireDemo();
  return (
    <Page>
      <main className="flex flex-col gap-8 py-12 text-14 leading-[1.45] print:gap-4 print:py-0 print:text-[10pt]">
        <header className="flex flex-col gap-2">
          <Eyebrow as="p">Modo demo · datos ficticios</Eyebrow>
          <h1 className="m-0 font-voice text-38 leading-[1.05] font-semibold print:text-[18pt]">
            {RUN_OF_SHOW_TITLE}
          </h1>
          <p className="m-0 max-w-[70ch] text-muted">
            Un mismo guion, dos maneras de contarlo: para dirección (cobertura, equidad, confianza)
            y para docentes (le toma unos 30 segundos). Diga una sola frase por paso.
          </p>
        </header>

        <section aria-labelledby="minutos" className="flex flex-col gap-2">
          <h2 id="minutos" className="m-0 text-16 font-semibold">
            Minuto a minuto
          </h2>
          <table className="w-full border-collapse text-left align-top">
            <thead>
              <tr className="border-b border-night">
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Minuto
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Qué pulsar
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Qué aparece
                </th>
                <th scope="col" className="py-2 font-semibold">
                  La frase
                </th>
              </tr>
            </thead>
            <tbody>
              {MINUTES.map((m) => (
                <tr key={m.time} className="border-b border-line align-top">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    <Record tone="inherit">{m.time}</Record>
                    <span className="font-semibold">{m.title}</span>
                  </th>
                  <td className="py-2 pr-3">{m.click}</td>
                  <td className="py-2 pr-3">
                    <span className="font-medium">Docente:</span> {m.docente}
                    <br />
                    <span className="font-medium">Familia:</span> {m.familia}
                  </td>
                  <td className="py-2">
                    <span className="font-medium">Dirección:</span> «{m.direccion}»
                    <br />
                    <span className="font-medium">Docentes:</span> «{m.docentes}»
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3 print:grid-cols-3 print:gap-4">
          <section aria-labelledby="preparar" className="flex flex-col gap-2">
            <h2 id="preparar" className="m-0 text-16 font-semibold">
              Antes de empezar
            </h2>
            <List items={CHECKLIST} />
          </section>
          <section aria-labelledby="red" className="flex flex-col gap-2">
            <h2 id="red" className="m-0 text-16 font-semibold">
              Si falla la red
            </h2>
            <List items={FALLBACK} />
          </section>
          <section aria-labelledby="no" className="flex flex-col gap-2">
            <h2 id="no" className="m-0 text-16 font-semibold">
              Lo que no se afirma
            </h2>
            <List items={DO_NOT_CLAIM} />
          </section>
        </div>
      </main>
    </Page>
  );
}
