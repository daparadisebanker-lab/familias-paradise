import type { ReactNode } from "react";

import { WorldBlock, WorldHeading } from "@/components/espacios";
import { Eyebrow, Record } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { Figure } from "@/components/viz";
import { BimesterForm, BimesterFormLegend } from "@/components/viz/academico/BimesterForm";
import { BIMESTER_ROMAN, bimesterName } from "@/lib/academics/bimesters";
import { bimesterForm } from "@/lib/academics/figures";
import type { EvidenceView, LearningView, SubjectView } from "@/lib/academics/learning";
import { GRADING_SCALE } from "@/lib/academics/scale";
import { formatShortDate, limaDateKey, numberWord, tieShortWords } from "@/lib/format";
import type { Stage } from "@/lib/domain/enums";

/**
 * Aprendizajes, per subject (v2 §5; DESIGN_GUIDE §8: «what the child can now do, per area,
 * as rows»). For each subject: what the class works on now, «lo que ya puede hacer» with
 * the evidence (what, when, who recorded it), what comes next, and «La forma del año»
 * across the four bimesters. Curriculum text is the school's (with its source); the
 * student's records are the database's, read under RLS by the page.
 *
 * Shared by the family page (/aprendizajes/[id]) and the student's (/estudiante/aprendizajes).
 */
export function LearningSubjects({
  view,
  name,
  world,
}: {
  view: LearningView;
  name: string;
  /** Inside the child's world (the family page): see `SubjectSection`. */
  world?: Stage;
}) {
  const current = view.now.bimester;
  if (world) {
    return (
      <>
        <nav aria-label="Cursos" className="fp-wsection-head">
          <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 p-0">
            {view.subjects.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.key}`}
                  className="flex min-h-[44px] items-center text-[15px] font-medium underline-offset-4 hover:underline"
                >
                  {s.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {view.subjects.map((s) => (
          <SubjectSection key={s.id} subject={s} name={name} current={current} world={world} />
        ))}
      </>
    );
  }
  return (
    <div className="flex flex-col">
      <nav aria-label="Cursos" className="pb-8">
        <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 p-0">
          {view.subjects.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.key}`}
                className="flex min-h-[44px] items-center text-[15px] font-medium underline-offset-4 hover:underline"
              >
                {s.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {view.subjects.map((s) => (
        <SubjectSection key={s.id} subject={s} name={name} current={current} />
      ))}
    </div>
  );
}

function SubjectSection({
  subject: s,
  name,
  current,
  world,
}: {
  subject: SubjectView;
  name: string;
  current: 1 | 2 | 3 | 4;
  /**
   * Inside the child's world: the subject's name on the world's ground (a tinted module in
   * Global Primary), its reading and its figure each on a small sheet beside it.
   */
  world?: Stage;
}) {
  const form = bimesterForm(s.name, s.results, s.evidenceByBimester, current, GRADING_SCALE);
  const evidenced = s.statements.filter((x) => x.evidence.length > 0);
  const loose = s.evidence.filter((e) => !e.statementId);
  const next = s.statements.filter((x) => x.evidence.length === 0).slice(0, 2);
  const details = [
    s.hoursPerWeek ? `${numberWord(s.hoursPerWeek, true)} horas a la semana` : null,
    s.englishTarget,
  ].filter(Boolean);
  const reading = (
    <>
      <Block label={`Ahora · ${bimesterName(current)}`}>
        {s.unitsNow.length ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {s.unitsNow.map((u) => (
              <li key={u.title} className="flex flex-col gap-1">
                <span className="text-16 font-semibold">{u.title}</span>
                {u.canDo.length ? (
                  <ul className="m-0 flex list-none flex-col gap-1 p-0 text-14">
                    {u.canDo.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                ) : null}
                <Record>{u.source}</Record>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-muted">
            {tieShortWords(
              "La unidad de este bimestre aparecerá cuando el colegio publique el sílabo. Mientras tanto, esto es lo que el curso trabajó en este bimestre el año pasado:",
            )}
          </p>
        )}
        {s.unitsNow.length ? null : s.workedNow.length ? (
          <Worked items={s.workedNow} />
        ) : (
          <p className="m-0 text-14 text-muted">
            El sitio del colegio no indica un ejemplo de este bimestre.
          </p>
        )}
      </Block>

      <Block label="Lo que ya puede hacer">
        {evidenced.length === 0 && loose.length === 0 ? (
          <p className="m-0 text-muted">
            {tieShortWords(
              `Todavía no hay evidencias de ${name} registradas en este curso. Cuando su docente registre una, aparecerá aquí con su fecha.`,
            )}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-6 p-0">
            {evidenced.map((x) => (
              <li key={x.id} className="flex flex-col gap-3">
                <p className="m-0 font-voice text-24 leading-[1.2] font-semibold">{x.text}</p>
                <EvidenceList items={x.evidence} />
              </li>
            ))}
            {loose.length ? (
              <li className="flex flex-col gap-3">
                <p className="m-0 font-voice text-24 leading-[1.2] font-semibold">
                  Otras evidencias
                </p>
                <EvidenceList items={loose} />
              </li>
            ) : null}
          </ul>
        )}
      </Block>

      <Block label="Lo que viene">
        {next.length === 0 && s.workedNext.length === 0 ? (
          <p className="m-0 text-muted">
            {tieShortWords(
              "Lo que el curso trabaja después se verá aquí cuando llegue el sílabo 2027.",
            )}
          </p>
        ) : (
          <>
            {next.length ? (
              <ul className="m-0 flex list-none flex-col p-0">
                {next.map((x) => (
                  <li key={x.id} className="border-t border-line py-2 first:border-t-0 first:pt-0">
                    {x.text}
                  </li>
                ))}
              </ul>
            ) : null}
            {s.workedNext.length ? (
              <>
                <p className="m-0 text-14 text-muted">
                  En el {bimesterName((current + 1) as 2 | 3 | 4)}, el año pasado:
                </p>
                <Worked items={s.workedNext} />
              </>
            ) : null}
          </>
        )}
      </Block>

      <Record>
        {s.fromSyllabus2026
          ? "Lo que el curso enseña: sitio web del colegio, escrito a partir de los sílabos 2026"
          : "Lo que el curso enseña: sitio web del colegio, pendiente de confirmar con el sílabo"}
      </Record>
    </>
  );
  const figure = (
    <>
      <Figure
        eyebrow="La forma del año"
        caption={`El resultado de cada bimestre en ${s.name}. Describe el trabajo de ${name}; no lo compara con nadie.`}
        source={form.scaleLabel}
        table={form.table}
        surface="paper"
      >
        <div className="flex flex-col gap-4">
          <BimesterForm data={form} />
          <BimesterFormLegend />
        </div>
      </Figure>
      {s.results.length > 0 ? (
        <ul className="m-0 flex list-none flex-col p-0 pt-4">
          {s.results.map((r) => (
            <li key={r.bimester} className="flex flex-col gap-1 border-t border-line py-3">
              <span>
                {bimesterName(r.bimester)}: {r.name} ({r.value})
              </span>
              {r.note ? <span className="text-muted">{r.note}</span> : null}
              <Record>
                Registrado el {formatShortDate(limaDateKey(r.recordedAt))}
                {r.recordedBy ? ` · ${r.recordedBy}` : ""}
              </Record>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
  if (world) {
    return (
      <section
        id={s.key}
        aria-labelledby={`curso-${s.key}`}
        className="flex scroll-mt-6 flex-col gap-(--world-gap)"
      >
        <div className="fp-wsection-head flex flex-col gap-2">
          <WorldHeading id={`curso-${s.key}`} stage={world}>
            {s.name}
          </WorldHeading>
          {details.length ? (
            <Record tone="inherit" className="fp-muted">
              {details.join(" · ")}
            </Record>
          ) : null}
        </div>
        <div className="grid min-w-0 grid-cols-1 items-start gap-(--world-gap) lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <WorldBlock className="gap-8">{reading}</WorldBlock>
          <WorldBlock>{figure}</WorldBlock>
        </div>
      </section>
    );
  }
  return (
    <section
      id={s.key}
      aria-labelledby={`curso-${s.key}`}
      className="scroll-mt-6 border-t border-line py-12"
    >
      <div className="grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h2
              id={`curso-${s.key}`}
              className="m-0 font-voice text-38 leading-[1.05] font-semibold tracking-[-0.02em]"
            >
              {s.name}
            </h2>
            {details.length ? <Record>{details.join(" · ")}</Record> : null}
          </div>
          {reading}
        </div>

        <div className="min-w-0 lg:pt-2">{figure}</div>
      </div>
    </section>
  );
}

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <Eyebrow as="h3" className="m-0">
        {label}
      </Eyebrow>
      {children}
    </div>
  );
}

function Worked({
  items,
}: {
  items: { id: string; title: string; why: string | null; when: string | null }[];
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {items.map((w) => (
        <li key={w.id} className="flex flex-col gap-1 rounded-block surface-paper p-4">
          <span className="font-medium">{w.title}</span>
          {w.why ? <span className="text-14 text-muted">{w.why}</span> : null}
          <Record>Trabajado en 2026{w.when ? ` · ${w.when}` : ""}</Record>
        </li>
      ))}
    </ul>
  );
}

function EvidenceList({ items }: { items: readonly EvidenceView[] }) {
  return (
    <ul className={cn("m-0 flex list-none flex-col gap-3 border-l border-line p-0 pl-4")}>
      {items.map((e) => (
        <li key={e.id} className="flex flex-col gap-1">
          <span>{e.what}</span>
          <Record>
            {[
              formatShortDate(e.observedOn),
              `${BIMESTER_ROMAN[e.bimester]} bim.`,
              e.recordedBy ?? "Docente de la sección",
              e.scale ? `${e.scale.name} (${e.scale.value})` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Record>
        </li>
      ))}
    </ul>
  );
}
