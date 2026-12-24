import { DecideForm } from "@/components/perfil/forms";
import { PANEL, PartValue } from "@/components/perfil/parts";
import { Record, TextLink, cn } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { formatDateTime, numberWord } from "@/lib/format";
import { PART_TITLE } from "@/lib/profile/model";
import { loadProposals } from "@/lib/profile/store";

import { AdminPage, Empty } from "../ui";

export const metadata = { title: staffTitle("Datos por revisar") };

/** What families gave about their children, to accept or return. Siblings are one decision. */
export default async function ProposalsPage() {
  const actor = await requireStaff(AREA_ROLES.admin);
  const proposals = await loadProposals(actor);
  const n = proposals.length;
  return (
    <AdminPage
      icon="estudiante"
      eyebrow="Datos de las familias"
      title={
        n === 0
          ? "Todos los datos están revisados."
          : n === 1
            ? "Una familia dio un dato nuevo."
            : `${numberWord(n, true, "m")} datos nuevos esperan su revisión.`
      }
      lead="Lo de antes sigue en uso hasta que usted acepte. Si algo no se entiende, devuélvalo con una nota y la familia lo corrige."
    >
      {n === 0 ? (
        <Empty>Cuando una familia corrija la ficha de su hijo, lo verá aquí.</Empty>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {proposals.map((p) => {
            const names = p.students.map((s) => s.name).join(", ");
            const before = p.students.find((s) => s.before)?.before ?? null;
            const title = p.part === "hogar" ? "Casa" : PART_TITLE[p.part];
            return (
              <li key={p.batch} className={cn(PANEL, "flex flex-col gap-6 py-6")} data-proposal>
                <div className="flex flex-col gap-1">
                  <h2 className="m-0 font-voice text-30 leading-[1.1] font-semibold">
                    {title} de {names}
                  </h2>
                  <Record>
                    {p.givenBy} · {formatDateTime(p.givenAt)}
                  </Record>
                  <span className="flex flex-wrap gap-x-4">
                    {p.students.map((s) => (
                      <TextLink
                        key={s.id}
                        href={`/perfil/${s.id}`}
                        className="inline-flex min-h-[44px] items-center text-14"
                      >
                        {s.name}, {s.section}
                      </TextLink>
                    ))}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-6 tablet:grid-cols-2 lg:grid-cols-3">
                  <section className="flex min-w-0 flex-col gap-2">
                    <h3 className="m-0 text-14 font-semibold">Lo nuevo</h3>
                    <PartValue record={p} />
                  </section>
                  <section className="flex min-w-0 flex-col gap-2">
                    <h3 className="m-0 text-14 font-semibold">Lo que está en uso</h3>
                    {before ? (
                      <PartValue record={{ part: p.part, data: before }} />
                    ) : (
                      <p className="m-0 text-muted">Nada todavía.</p>
                    )}
                  </section>
                  <DecideForm batch={p.batch} what={`${title} de ${names}`} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AdminPage>
  );
}
