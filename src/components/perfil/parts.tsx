import type { ReactNode } from "react";

import { SubjectIcon } from "@/components/silabos/SubjectArt";
import { Record, cn } from "@/components/ui";
import { Initials } from "@/components/vivo";
import { BIMESTER_ROMAN, BIMESTERS, bimesterName, type Bimester } from "@/lib/academics/bimesters";
import type { LearningView, SubjectView } from "@/lib/academics/learning";
import { formatDate, formatShortDate } from "@/lib/format";
import {
  DOCUMENTS,
  phoneWords,
  SOURCE_WORDS,
  type PartData,
  type ProfileRecord,
} from "@/lib/profile/model";

/** The pieces the profile shares between the family, the staff and the office. */

export function Block({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-t`}
      className="flex min-w-0 scroll-mt-6 flex-col gap-4"
      data-block={id}
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-t`} className="m-0 font-voice text-30 leading-[1.1] font-semibold">
          {title}
        </h2>
        {lead ? <p className="m-0 max-w-[60ch] text-14 text-muted">{lead}</p> : null}
      </div>
      {children}
    </section>
  );
}

export const PANEL = "rounded-panel surface-paper px-4 py-2 tablet:px-6";
const TEL = "font-medium underline underline-offset-4";

/** Whom to call, in order. Each number calls. */
export function CallList({ people }: { people: PartData["emergencia"]["people"] }) {
  return (
    <ol className="m-0 flex list-none flex-col p-0" data-call-list>
      {people.map((p) => (
        <li
          key={p.name + p.phone}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3 first:border-0"
        >
          <Initials name={p.name} />
          <span className="flex min-w-0 flex-1 basis-[120px] flex-col">
            <span className="font-medium [overflow-wrap:anywhere]">{p.name}</span>
            <Record>{p.relationship}</Record>
          </span>
          <a
            href={`tel:${p.phone}`}
            aria-label={`Llamar a ${p.name}: ${phoneWords(p.phone)}`}
            className={cn(TEL, "inline-flex min-h-[44px] items-center lining-nums")}
          >
            {phoneWords(p.phone)}
          </a>
        </li>
      ))}
    </ol>
  );
}

/** The value of one part, in words. */
export function PartValue({
  record: r,
  people = [],
}: {
  record: Pick<ProfileRecord, "part" | "data">;
  /** Names for «Quién paga». */
  people?: { id: string; name: string }[];
}) {
  if (r.part === "emergencia")
    return <CallList people={(r.data as PartData["emergencia"]).people} />;
  const rows: [string, ReactNode][] = [];
  if (r.part === "identidad") {
    const d = r.data as PartData["identidad"];
    rows.push([DOCUMENTS[d.documentKind], d.documentNumber]);
    if (d.birthPlace) rows.push(["Nació en", d.birthPlace]);
  } else if (r.part === "hogar") {
    const d = r.data as PartData["hogar"];
    rows.push(["Dirección", d.address]);
    if (d.reference) rows.push(["Referencia", d.reference]);
    if (d.phone)
      rows.push([
        "Teléfono",
        <a key="t" href={`tel:${d.phone}`} className={TEL}>
          {phoneWords(d.phone)}
        </a>,
      ]);
  } else {
    const d = r.data as PartData["pago"];
    rows.push(["Persona", people.find((p) => p.id === d.guardianId)?.name ?? "Usted"]);
  }
  return (
    <dl className="m-0 flex flex-col gap-3" data-part-value={r.part}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex flex-col">
          <dt className="text-14 text-muted">{k}</dt>
          <dd className="m-0 [overflow-wrap:anywhere] lining-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Who gave a value, when, and whether the family has said this year that it still holds. */
export function Provenance({ record: r, me }: { record: ProfileRecord; me?: string }) {
  const who =
    r.source === "familia" && me
      ? r.givenByGuardian === me
        ? "Lo dio usted"
        : "Lo dio su hogar"
      : r.givenBy
        ? `${SOURCE_WORDS[r.source]}: ${r.givenBy}`
        : SOURCE_WORDS[r.source];
  return (
    <Record>
      {who} · {formatDate(r.givenAt)}
      {r.confirmedAt ? ` · Sigue igual, ${formatDate(r.confirmedAt)}` : ""}
    </Record>
  );
}

/**
 * SW-15 and SW-10 · one row per course, its four bimesters side by side, so a year reads
 * along the row. A row opens into what stands behind it: the level in words, the teacher's
 * sentence and the evidence. No average, no line between courses, no other student.
 */
export function CourseRows({ view, name }: { view: LearningView; name: string }) {
  return (
    <div className={cn(PANEL, "py-0")} data-course-rows>
      <div
        aria-hidden="true"
        className="hidden items-center gap-4 border-b border-line py-3 type-record text-12 tablet:grid tablet:grid-cols-[32px_minmax(0,1fr)_repeat(4,48px)_16px]"
      >
        <span />
        <span>Curso</span>
        {BIMESTERS.map((b) => (
          <span key={b} className={cn("text-center", b === view.now.bimester && "font-semibold")}>
            {BIMESTER_ROMAN[b]}
          </span>
        ))}
      </div>
      {view.subjects.map((s) => (
        <CourseRow key={s.id} subject={s} now={view.now.bimester} name={name} />
      ))}
    </div>
  );
}

// On a phone the bimesters stand under the course's name, in their own order.
const PHONE_COLUMN: { [b in Bimester]: string } = {
  1: "max-tablet:col-start-2",
  2: "max-tablet:col-start-3",
  3: "max-tablet:col-start-4",
  4: "max-tablet:col-start-5",
};

function CourseRow({ subject: s, now, name }: { subject: SubjectView; now: number; name: string }) {
  const evidence = [...s.evidence].sort((a, b) => b.observedOn.localeCompare(a.observedOn));
  return (
    <details className="group border-t border-line first:border-0" data-course={s.key}>
      <summary className="grid min-h-[64px] cursor-pointer list-none grid-cols-[28px_repeat(4,minmax(0,1fr))_16px] items-center gap-x-2 gap-y-2 py-3 tablet:grid-cols-[32px_minmax(0,1fr)_repeat(4,48px)_16px] tablet:gap-4 [&::-webkit-details-marker]:hidden">
        <SubjectIcon area={s.key} size={24} />
        <span className="font-medium max-tablet:col-span-4 max-tablet:text-16">{s.name}</span>
        {BIMESTERS.map((b) => {
          const r = s.results.find((x) => x.bimester === b);
          return (
            <span
              key={b}
              className={cn(
                "flex min-h-[32px] items-center justify-center gap-1 rounded-mark text-14 lining-nums max-tablet:row-start-2",
                PHONE_COLUMN[b],
                r ? "bg-ground font-semibold" : "text-muted",
              )}
            >
              <span className="sr-only">{bimesterName(b)}: </span>
              <span aria-hidden="true" className="text-12 font-normal tablet:hidden">
                {BIMESTER_ROMAN[b]}
              </span>
              {r ? (
                <>
                  {r.value}
                  <span className="sr-only">, {r.name}</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">{b === now ? "·" : "–"}</span>
                  <span className="sr-only">{b === now ? "en curso" : "sin resultado"}</span>
                </>
              )}
            </span>
          );
        })}
        <svg
          viewBox="0 0 16 16"
          width={16}
          height={16}
          aria-hidden="true"
          className="col-start-6 row-start-1 transition-state group-open:rotate-180 tablet:col-start-7"
        >
          <path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth={1.75} />
        </svg>
      </summary>
      <div className="grid gap-6 pb-6 tablet:grid-cols-2 tablet:pl-12">
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="m-0 text-14 font-semibold">Resultados</h3>
          {s.results.length === 0 ? (
            <p className="m-0 text-14 text-muted">Todavía no hay un resultado en este curso.</p>
          ) : (
            s.results.map((r) => (
              <div key={r.bimester} className="flex flex-col gap-1">
                <p className="m-0">
                  {bimesterName(r.bimester)}: {r.name} ({r.value})
                </p>
                {r.note ? (
                  <p className="m-0 font-voice text-20 leading-[1.3] italic">{r.note}</p>
                ) : null}
                <Record>
                  {[r.recordedBy, formatShortDate(r.recordedAt)].filter(Boolean).join(" · ")}
                </Record>
              </div>
            ))
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="m-0 text-14 font-semibold">Su portafolio</h3>
          {evidence.length === 0 ? (
            <p className="m-0 text-14 text-muted">
              Todavía no hay una evidencia de {name} en este curso.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {evidence.map((e) => (
                <li key={e.id} className="flex flex-col gap-1">
                  <span>{e.what}</span>
                  <Record>
                    {[
                      formatShortDate(new Date(`${e.observedOn}T12:00:00-05:00`)),
                      e.recordedBy,
                      e.scale ? `${e.scale.name} (${e.scale.value})` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Record>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </details>
  );
}
