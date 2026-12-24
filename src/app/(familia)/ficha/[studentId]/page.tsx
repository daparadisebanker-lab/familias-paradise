import { notFound } from "next/navigation";
import { z } from "zod";

import { RecordStep } from "@/components/perfil/forms";
import { Block, PANEL, PartValue, Provenance } from "@/components/perfil/parts";
import { BackArrow, ButtonLink, Eyebrow, Page, Record, TextLink, cn } from "@/components/ui";
import { Initials } from "@/components/vivo/parts";
import { StageScope } from "@/components/stage";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { ageOn, formatAge, numberWord } from "@/lib/format";
import {
  FAMILY_PARTS,
  PART_READERS,
  PART_STATE_WORDS,
  PART_TITLE,
  partState,
  type FamilyPart,
} from "@/lib/profile/model";
import { current, loadFamilyFile, ofPart, proposed, type FamilyFile } from "@/lib/profile/store";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "La ficha de su hijo" };

/** Whom to call matters most: it stands first. */
const CARDS: readonly FamilyPart[] = ["emergencia", "hogar", "identidad"];
const ASKS = ["falta", "devuelto", "por_confirmar"];
const MISSING: { [k in FamilyPart]: string } = {
  identidad: "Todavía no tenemos su documento.",
  hogar: "Todavía no tenemos la dirección de su casa.",
  emergencia: "Todavía no sabemos a quién llamar en una emergencia.",
};

/**
 * SW-12 to SW-14 · what the school keeps about one child, as the family reads it: who gave
 * each value, who may see it, and one button to say that it still holds. Then the people who
 * are with the child at school. No other student appears here.
 */
export default async function FamilyFilePage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const file = await loadFamilyFile(actor, id.data);
  if (!file) notFound();
  const { student: st } = file;
  const now = (await requestClock()).now();
  const part = (p: FamilyPart) => ofPart(file.records, p, p === "identidad" ? 0 : file.household);
  const asks = FAMILY_PARTS.filter((p) => ASKS.includes(partState(part(p), st.schoolYear))).length;
  const pays = current(ofPart(file.records, "pago"));

  return (
    <Page width="page">
      <header className="flex h-[56px] items-center">
        <TextLink
          href="/cuenta#hijos"
          className="flex min-h-[44px] items-center gap-2 text-[15px] no-underline hover:underline"
        >
          <BackArrow />
          Cuenta
        </TextLink>
      </header>
      <main className="flex flex-1 flex-col gap-12 pt-6 pb-16 lg:pt-12">
        <div className="flex flex-col gap-4">
          <Eyebrow>
            {st.sectionName}
            {st.birthDate ? ` · ${formatAge(ageOn(st.birthDate, now))}` : ""}
          </Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-60">
            La ficha de {st.firstName}
          </h1>
          <p className="m-0 max-w-[56ch] text-muted" data-file-asks={asks}>
            {asks === 0
              ? "Todo está al día. Si algo cambia, corríjalo aquí."
              : asks === 1
                ? "Una parte espera su respuesta. Lo demás está al día."
                : `${numberWord(asks, true)} partes esperan su respuesta. Diga si siguen igual o corríjalas.`}
          </p>
          {file.siblings.length ? (
            <nav aria-label="Sus otros hijos" className="flex flex-wrap gap-x-6">
              {file.siblings.map((s) => (
                <TextLink
                  key={s.id}
                  href={`/ficha/${s.id}`}
                  className="inline-flex min-h-[44px] items-center"
                >
                  La ficha de {s.firstName}
                </TextLink>
              ))}
            </nav>
          ) : null}
        </div>

        <ul className="m-0 grid list-none grid-cols-1 items-stretch gap-4 p-0 lg:grid-cols-3">
          {CARDS.map((p) => (
            <FamilyPartCard key={p} part={p} file={file} me={actor.id} />
          ))}
        </ul>

        {pays ? (
          <Block id="pago" title="Quién paga" lead={PART_READERS.pago}>
            <div className={cn(PANEL, "flex flex-col gap-2 py-4 lg:max-w-[480px]")}>
              <p className="m-0">Usted es la persona responsable del pago de {st.firstName}.</p>
              <p className="m-0 text-14 text-muted">Para cambiarlo, escriba a la oficina.</p>
            </div>
          </Block>
        ) : null}

        <Block
          id="equipo"
          title="Quiénes le acompañan"
          lead="Su mensaje llega primero a la tutoría, que invita a otro docente si hace falta."
        >
          <StageScope stage={st.stage} variant="personal">
            <ul className={cn(PANEL, "m-0 grid list-none gap-x-12 lg:grid-cols-2")}>
              {file.teachers.map((t) => (
                <li
                  key={`${t.name}-${t.area}`}
                  className="flex items-center gap-4 border-t border-line py-3 first:border-0"
                >
                  <Initials name={t.name} />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{t.name}</span>
                    <Record>{t.tutor ? "Tutoría" : (t.area ?? "Docente")}</Record>
                  </span>
                </li>
              ))}
            </ul>
          </StageScope>
          <ButtonLink
            href={`/comunicacion/nueva?hijo=${st.id}`}
            variant="secondary"
            className="self-start"
          >
            Escribir al colegio
          </ButtonLink>
        </Block>
      </main>
    </Page>
  );
}

function FamilyPartCard({ part, file, me }: { part: FamilyPart; file: FamilyFile; me: string }) {
  const { student: st } = file;
  const records = ofPart(file.records, part, part === "identidad" ? 0 : file.household);
  const state = partState(records, st.schoolYear);
  const now = current(records);
  const next = proposed(records);
  const shown = next ?? now;
  const title = PART_TITLE[part];
  const back = state === "devuelto" ? records[0] : null;
  const edit = `/ficha/${st.id}/${part}`;
  return (
    <li
      id={part}
      className="flex min-w-0 scroll-mt-6 flex-col gap-4 rounded-panel surface-paper p-4 tablet:p-6"
      data-family-part={part}
      data-state={state}
    >
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-voice text-30 leading-[1.1] font-semibold">{title}</h2>
        <p
          className={cn(
            "m-0 text-14 font-medium",
            state === "falta" || state === "devuelto" ? "text-alert-ink" : "text-muted",
          )}
        >
          {PART_STATE_WORDS[state]}
        </p>
      </div>
      {back ? (
        <p className="m-0 rounded-block bg-alert-bg p-3 text-14 text-alert-ink">
          La oficina escribió: {back.note}
        </p>
      ) : null}
      {shown ? (
        <>
          <PartValue record={shown} />
          <Provenance record={shown} me={me} />
        </>
      ) : (
        <p className="m-0">{MISSING[part]}</p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
        {now && (state === "por_confirmar" || state === "devuelto") ? (
          <RecordStep
            id={now.id}
            does="confirmar"
            words="Sigue igual"
            label={`${title}: sigue igual`}
          />
        ) : null}
        {state === "falta" ? (
          <ButtonLink href={edit} aria-label={`Completar: ${title}`}>
            Completar
          </ButtonLink>
        ) : (
          <TextLink
            href={edit}
            aria-label={`Corregir: ${title}`}
            className="inline-flex min-h-[44px] items-center"
          >
            Corregir
          </TextLink>
        )}
        {next && next.givenByGuardian === me ? (
          <RecordStep id={next.id} does="retirar" words="Retirar" label={`Retirar: ${title}`} />
        ) : null}
      </div>
      <p className="m-0 text-14 text-muted">{PART_READERS[part]}</p>
    </li>
  );
}
