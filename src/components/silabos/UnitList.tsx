import { Record } from "@/components/ui";
import { FIELD_LABEL, missingIn, UNIT_FIELDS, weeksWords, type Unit } from "@/lib/syllabus/model";

/**
 * A bimester as a document: every course, whoever wrote it and however it arrived, in the same
 * form. A part nobody wrote stays empty and says so.
 */
export function UnitList({ units, level = 3 }: { units: readonly Unit[]; level?: 3 | 4 }) {
  const H = level === 3 ? "h3" : "h4";
  return (
    <ol className="m-0 flex list-none flex-col p-0" data-units>
      {units.map((u, i) => {
        const missing = missingIn(u);
        return (
          <li
            key={i}
            className="grid grid-cols-1 gap-4 border-t border-line py-8 first:border-0 first:pt-0 tablet:grid-cols-[56px_minmax(0,1fr)]"
          >
            <span
              aria-hidden="true"
              className="font-voice text-48 leading-[0.9] font-semibold [font-variant-numeric:lining-nums] max-tablet:hidden"
            >
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex flex-col gap-1">
                <Record>{[`Unidad ${i + 1}`, weeksWords(u)].filter(Boolean).join(" · ")}</Record>
                <H className="m-0 font-voice text-30 leading-[1.1] font-semibold [overflow-wrap:anywhere]">
                  {u.title || "Sin título"}
                </H>
              </div>
              <dl className="m-0 grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-2">
                {UNIT_FIELDS.filter((f) => u[f].length > 0).map((f) => (
                  <div key={f} className="flex min-w-0 flex-col gap-1">
                    <dt className="text-14 font-semibold">{FIELD_LABEL[f]}</dt>
                    {u[f].map((item, n) => (
                      <dd key={n} className="m-0 leading-[1.45] [overflow-wrap:anywhere]">
                        {item}
                      </dd>
                    ))}
                  </div>
                ))}
              </dl>
              {missing.length ? <Missing words={missing} /> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function Missing({ words }: { words: string[] }) {
  const last = words.at(-1);
  return (
    <p
      className="m-0 self-start rounded-block border border-dashed border-edge px-3 py-2 text-14"
      data-missing
    >
      Falta {words.length > 1 ? `${words.slice(0, -1).join(", ")} y ${last}` : last}.
    </p>
  );
}
