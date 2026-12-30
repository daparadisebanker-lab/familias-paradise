import type { Metadata } from "next";
import { cookies } from "next/headers";

import { Block, FridayWindows, InvitationHero, SchoolPath } from "@/components/admision/parts";
import { FirstMoment } from "@/components/admision/FirstMoment";
import { SCHOOL_WHATSAPP } from "@/components/espacios/Reach";
import { Eyebrow, Imagotype, Page, PageFooter, Record, TopBar } from "@/components/ui";
import { buttonClassName } from "@/components/ui/button-styles";
import { BigDay } from "@/components/vivo";
import { ADMISSION_SITE } from "@/content/admission";
import { familyPhase, levelLabel } from "@/lib/admission/model";
import { readInvitation } from "@/lib/admission/store";
import { STAGE_ATTR, STAGE_LABEL } from "@/lib/domain/enums";
import { formatDate, formatLongDate, formatTime, limaDateKey, tieShortWords } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { Door } from "../../Door";
import { openedCookie } from "./cookie";
import { AnswerForm, EraseForm, OpenForm } from "./forms";

/** Nothing about the family in what a chat app's preview reads. */
export const metadata: Metadata = {
  title: "Una invitación",
  description: "Paradise International College, Tacna.",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
  openGraph: null,
  twitter: null,
};

/** What the 45-minute visit is, as the admission team runs it. */
const VISIT = [
  ["Los escuchamos", "Qué es lo más importante para ustedes al elegir colegio."],
  ["Conocen su etapa", "Lo que se aprende en su grado, con el trabajo de este año."],
  ["Resolvemos sus dudas", "Costos, requisitos y los pasos que siguen."],
] as const;

/**
 * A visiting family's private page: an invitation that belongs to their child, and after the
 * visit the first Momento. It costs one press to open, so a chat preview sees no name.
 */
export default async function InvitationPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ abre?: string }>;
}) {
  const { token } = await params;
  const now = (await requestClock()).now();
  const i = await readInvitation(token, now);
  if (!i) return <Gone erased={token === "borrada"} />;

  const cookie = openedCookie(i.id, i.moment !== null);
  if ((await cookies()).get(cookie.name)?.value !== cookie.value) {
    return (
      <Door
        left={<Imagotype />}
        right="Admisión"
        window="always"
        note="Si ustedes no esperaban este mensaje, pueden cerrar esta página."
      >
        <div className="flex flex-col gap-4">
          <Eyebrow as="h1">Paradise International College</Eyebrow>
          <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-60">
            {i.moment ? "Les escribimos algo que vimos." : "Una invitación para su familia."}
          </p>
          <p className="m-0 text-muted">La preparamos solo para ustedes.</p>
        </div>
        <OpenForm token={token} />
      </Door>
    );
  }

  const phase = familyPhase({ ...i, approved: i.moment !== null }, now);
  const child = i.childName;
  const stage = STAGE_ATTR[i.stage];
  const grade = levelLabel(i.stage, i.level);
  const line = {
    antes: `Familia ${i.familyName}, los esperamos.`,
    pasada: `Familia ${i.familyName}, los extrañamos.`,
    despues: `Familia ${i.familyName}, gracias por venir.`,
    momento: "Esto vimos cuando vinieron.",
  }[phase];
  return (
    <Page stage={stage}>
      <TopBar left={<Imagotype />} right="Admisión" className="px-0" />
      <main
        className="grid flex-1 grid-cols-1 items-start gap-12 pt-4 pb-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:pt-8"
        data-phase={phase}
      >
        <div className="min-w-0 lg:sticky lg:top-6">
          <InvitationHero
            stage={i.stage}
            eyebrow={phase === "momento" ? "Su primer Momento" : "Una invitación para"}
            name={child}
            line={line}
            record={`${STAGE_LABEL[i.stage]} · ${grade} · ${i.entryYear}`}
            opening={(await searchParams).abre === "1"}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-12 lg:gap-16">
          {phase === "antes" ? (
            <>
              <BigDay date={limaDateKey(i.visitAt)} spoken={formatLongDate(i.visitAt)}>
                <Eyebrow>Su visita</Eyebrow>
                <p className="m-0">
                  A las {formatTime(i.visitAt)}, con {i.host}
                </p>
                {i.confirmedAt ? <Record>Confirmada</Record> : null}
              </BigDay>
              {i.confirmedAt ? (
                <Confirmed words={i.familyWords} consent={i.consentAt !== null} child={child} />
              ) : (
                <AnswerForm token={token} child={child} />
              )}
              <Block title="Cuarenta y cinco minutos, sin apuro">
                <ol className="m-0 flex list-none flex-col p-0">
                  {VISIT.map(([title, text]) => (
                    <li key={title} className="flex flex-col gap-1 border-t border-line py-4">
                      <span className="font-voice text-24 leading-[1.2] font-semibold">
                        {title}
                      </span>
                      <span className="text-muted">{text}</span>
                    </li>
                  ))}
                </ol>
              </Block>
            </>
          ) : null}
          {phase === "pasada" ? (
            <Block title="¿Buscamos otro día?">
              <p className="m-0 max-w-[52ch] text-muted">
                La visita era el {formatLongDate(i.visitAt)}. Escríbannos y elegimos otra fecha.
              </p>
              <Talk />
            </Block>
          ) : null}
          {phase === "despues" ? (
            i.consentAt ? (
              <Block title={`Estamos escribiendo lo que vimos en ${child}.`}>
                <p className="m-0 max-w-[52ch] text-muted">
                  Lo lee una segunda persona del colegio antes que ustedes. Cuando esté listo, les
                  escribimos y se abre aquí mismo.
                </p>
              </Block>
            ) : (
              <Block title={`¿Quieren leer lo que vimos en ${child}?`}>
                <p className="m-0 max-w-[52ch] text-muted">
                  Lo escribe quien los recibió, solo si ustedes lo autorizan.
                </p>
                <AnswerForm token={token} child={child} after />
              </Block>
            )
          ) : null}
          {i.moment ? (
            <>
              <FirstMoment
                words={i.moment}
                child={child}
                author={i.moment.author}
                day={formatDate(i.visitedAt ?? i.visitAt)}
              />
              <Block title="Así llegan los viernes en Paradise.">
                <FridayWindows />
                <p className="m-0 max-w-[56ch] text-muted">
                  {tieShortWords(
                    "Cada semana, el colegio escribe a cada familia algo que vio esos días. Lo revisa su tutoría y llega el viernes a las 4:00 p. m.",
                  )}
                </p>
              </Block>
            </>
          ) : null}
          <Block title={`El camino de ${child}`}>
            <SchoolPath child={child} stage={i.stage} level={i.level} entryYear={i.entryYear} />
          </Block>
          {i.moment ? (
            <Block title="¿Seguimos conversando?">
              <p className="m-0 max-w-[52ch] text-muted">
                Les contamos el paso que sigue y respondemos lo que haya quedado pendiente.
              </p>
              <Talk primary />
            </Block>
          ) : null}
        </div>
      </main>
      <div className="flex flex-col gap-2 border-t border-line pt-6 pb-8">
        <EraseForm token={token} />
        <div className="[&>footer]:px-0">
          <PageFooter
            note={`Solo ustedes y el equipo de admisión ven esta página. Se borra el ${formatLongDate(i.expiresAt)}.`}
          />
        </div>
      </div>
    </Page>
  );
}

function Talk({ primary = false }: { primary?: boolean }) {
  return (
    <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center tablet:gap-6">
      <a
        href={SCHOOL_WHATSAPP}
        className={buttonClassName(
          primary ? "primary" : "secondary",
          "shrink-0 no-underline tablet:w-auto",
        )}
      >
        Escribir a admisión
      </a>
      {primary ? (
        <a href={ADMISSION_SITE} className={buttonClassName("text")}>
          Ver costos y pasos
        </a>
      ) : null}
    </div>
  );
}

function Confirmed({
  words,
  consent,
  child,
}: {
  words: string | null;
  consent: boolean;
  child: string;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-panel surface-paper p-6 lg:p-8" data-confirmed>
      <Eyebrow as="h2">{words ? "Lo que nos contaron" : "Todo listo"}</Eyebrow>
      <p className="m-0 font-voice text-24 leading-[1.2] font-semibold [overflow-wrap:anywhere]">
        {words ? words : `Ya queremos conocer a ${child}.`}
      </p>
      <p className="m-0 text-muted">
        {consent
          ? `Después de la visita, aquí mismo leerán algo que vimos en ${child}.`
          : "Eligieron que no escribamos un Momento de la visita. Después podrán cambiarlo aquí."}
      </p>
      <a href={SCHOOL_WHATSAPP} className={buttonClassName("text", "self-start")}>
        Cambiar la fecha por WhatsApp
      </a>
    </section>
  );
}

function Gone({ erased }: { erased: boolean }) {
  return (
    <Door left={<Imagotype />} right="Admisión">
      <div className="flex flex-col gap-4">
        <Eyebrow as="h1">{erased ? "Invitación borrada" : "Enlace no disponible"}</Eyebrow>
        <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-60">
          {erased ? "Ya no guardamos nada de esta visita." : "Este enlace ya no abre."}
        </p>
        <p className="m-0 text-muted">
          {erased
            ? "Si más adelante quieren volver, los recibimos con gusto."
            : "Puede que haya vencido o que se copiara incompleto. Escríbannos y les enviamos otro."}
        </p>
      </div>
      <a href={SCHOOL_WHATSAPP} className={buttonClassName("primary", "no-underline")}>
        Escribir a admisión
      </a>
    </Door>
  );
}
