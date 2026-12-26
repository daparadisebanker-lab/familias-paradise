import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
  Button,
  Eyebrow,
  FlagBlock,
  Record as RecordText,
  StaffMark,
  TextLink,
} from "@/components/ui";
import { getActor, homeFor, type GuardianActor, type StaffActor } from "@/lib/auth/guards";
import { STAFF_METADATA, STAFF_TEAM, staffTitle } from "@/lib/brand";
import { getAccountSummary } from "@/lib/consent/account";
import { CONSENT_STEP_PATH } from "@/lib/consent/guard";
import { getConsentOverview } from "@/lib/consent/service";
import { CONSENT_LABEL, type ConsentState } from "@/lib/consent/state";
import { CONSENT_KINDS, STAGE_LABEL } from "@/lib/domain/enums";
import { requestClock } from "@/lib/request-clock";

import { savePreferencesAction, signOut, signOutEverywhere } from "./actions";
import { AccountScreen, field, formatDate, Notice, Row, Section } from "./parts";

export async function generateMetadata(): Promise<Metadata> {
  const actor = await getActor();
  return actor.kind === "staff"
    ? { ...STAFF_METADATA, title: staffTitle("Cuenta") }
    : { title: "Cuenta y privacidad" };
}

const DONE: Record<string, string> = {
  autorizaciones: "Guardamos sus autorizaciones. Rigen desde ahora.",
  avisos: "Guardamos cómo prefiere que le avisemos.",
  solicitud: "Enviamos su solicitud a la oficina. Le responderán por su medio de contacto.",
};
const ERRORS: Record<string, string> = {
  whatsapp_unavailable:
    "Para avisarle por WhatsApp necesitamos un celular registrado y su autorización de WhatsApp.",
  email_unavailable: "No tenemos un correo suyo registrado. La oficina puede agregarlo.",
  horario: "Revise el horario de silencio: indique una hora de inicio y una de fin distintas.",
  guardar: "No pudimos guardar el cambio. Intente de nuevo en unos minutos.",
};

const STATE_WORD: Record<ConsentState, string> = {
  otorgado: "Autorizado",
  por_renovar: "Texto nuevo por revisar",
  denegado: "No autorizado",
  retirado: "Retirado",
  sin_respuesta: "Sin respuesta",
};
/** The sections of the account letter, for the index beside it on wide screens. */
const INDEX = [
  { id: "hijos", label: "Sus hijos" },
  { id: "quien", label: "Quién ve qué" },
  { id: "autorizaciones", label: "Autorizaciones" },
  { id: "avisos", label: "Cómo le avisamos" },
  { id: "datos", label: "Sus datos" },
  { id: "sesion", label: "Sesión" },
];

const DECISION_WORD = {
  otorgado: "Autorizó",
  denegado: "No autorizó",
  retirado: "Retiró",
} as const;

/** Who can see what, as the database enforces it (docs/SECURITY_MODEL.md §3). */
const WHO_SEES = [
  {
    who: "Usted y su hogar",
    what: "Cada persona con vínculo verificado ve los Momentos entregados de sus hijos y solo sus propias respuestas.",
  },
  {
    who: "Tutora y docentes de la sección",
    what: "Escriben y revisan los Momentos de su sección, leen las respuestas de la familia y saben qué autorizó usted.",
  },
  {
    who: "Coordinación y dirección",
    what: "Ven cuántos Momentos hay por sección. Para leer un Momento concreto deben escribir un motivo, y esa lectura queda registrada.",
  },
  {
    who: "Psicología",
    what: "Solo los Momentos de una semana difícil que la tutora le deriva.",
  },
  {
    who: "Oficina",
    what: "Nombres, secciones, contactos y vínculos. Nunca el contenido de los Momentos ni sus respuestas.",
  },
  { who: "Otras familias", what: "Nada de lo suyo ni de sus hijos." },
];

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getActor();
  if (actor.kind === "anonymous") redirect("/entrar");
  if (actor.kind !== "guardian")
    return <StaffAccount staff={actor.kind === "staff" ? actor : null} />;
  const params = await searchParams;
  return (
    <GuardianAccount
      actor={actor}
      done={String(params.hecho ?? "")}
      error={String(params.error ?? "")}
    />
  );
}

async function GuardianAccount({
  actor,
  done,
  error,
}: {
  actor: GuardianActor;
  done: string;
  error: string;
}) {
  const now = (await requestClock()).now();
  const [account, consent] = await Promise.all([
    getAccountSummary(actor),
    getConsentOverview(actor, now),
  ]);
  const names = account.children.map((c) => c.firstName);
  const childList =
    names.length > 1 ? `${names.slice(0, -1).join(", ")} y ${names.at(-1)}` : (names[0] ?? "");
  const p = account.preferences;

  return (
    <AccountScreen
      right="Cuenta"
      footer={{
        record: "Solo usted ve esta página",
        note: "Si algo no está bien, escriba a la oficina o a su tutora.",
      }}
    >
      <main className="grid min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-x-16">
        <nav
          aria-label="En esta página"
          className="hidden lg:sticky lg:top-0 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col lg:self-start lg:pt-12"
        >
          <Eyebrow as="p" className="m-0 pb-3">
            En esta página
          </Eyebrow>
          <ul className="m-0 flex list-none flex-col p-0">
            {INDEX.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="flex min-h-[44px] items-center border-t border-line text-[15px] font-medium no-underline transition-state hover:text-stage-deep"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <header className="flex flex-col gap-4 pt-8 lg:col-start-2 lg:pt-12">
          <Eyebrow as="p">Cuenta y privacidad</Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-[1.05] font-semibold tracking-[-0.02em] lg:text-60 lg:leading-[1]">
            Usted decide quién ve qué.
          </h1>
          <p className="m-0 text-muted">
            {account.guardian.fullName}
            {childList ? ` · familia de ${childList}` : ""}
          </p>
          {done && DONE[done] ? <Notice>{DONE[done]}</Notice> : null}
          {consent.pending.length > 0 && account.children.length > 0 ? (
            <FlagBlock
              title="Falta su respuesta a una autorización."
              action={
                <TextLink
                  href={`${CONSENT_STEP_PATH}?desde=cuenta`}
                  className="inline-flex min-h-[44px] items-center"
                >
                  Responder ahora
                </TextLink>
              }
            >
              Mientras falte, no podemos mostrarle los Momentos.
            </FlagBlock>
          ) : null}
        </header>

        <div className="flex min-w-0 flex-col lg:col-start-2">
          <Section id="hijos" eyebrow="Sus hijos y quién los ve">
            {account.children.length === 0 ? (
              <p className="m-0 text-muted">
                La oficina aún no confirma su vínculo con el estudiante. Cuando lo haga, lo verá
                aquí.
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-x-8 gap-y-6 tablet:grid-cols-2">
              {account.children.map((c) => (
                <article key={c.id} className="flex flex-col gap-3 border-t border-line pt-4">
                  <h3 className="m-0 font-voice text-30 leading-[1.15] font-semibold">
                    {c.firstName}
                  </h3>
                  <RecordText>
                    {c.sectionName} · {STAGE_LABEL[c.stage]}
                  </RecordText>
                  <TextLink
                    href={`/ficha/${c.id}`}
                    className="inline-flex min-h-[44px] items-center self-start"
                  >
                    La ficha de {c.firstName}: sus datos y a quién llamar
                  </TextLink>
                  <dl className="m-0 flex flex-col gap-2 text-16">
                    <div>
                      <dt className="inline font-medium">En su hogar: </dt>
                      <dd className="m-0 inline">
                        {c.household
                          .map((h) =>
                            h.isSelf
                              ? `usted (${h.relationship})`
                              : `${h.name} (${h.relationship})`,
                          )
                          .join(", ")}
                        .
                      </dd>
                    </div>
                    {c.otherHouseholds > 0 ? (
                      <div>
                        <dt className="inline font-medium">En otro hogar: </dt>
                        <dd className="m-0 inline">
                          {c.otherHouseholds === 1
                            ? "una persona con vínculo verificado por la oficina."
                            : `${c.otherHouseholds} personas con vínculo verificado por la oficina.`}
                        </dd>
                      </div>
                    ) : null}
                    <div>
                      <dt className="inline font-medium">En el colegio: </dt>
                      <dd className="m-0 inline">
                        {[
                          c.tutor ? `${c.tutor}, tutoría` : null,
                          ...c.teachers.map((t) => (t.area ? `${t.name}, ${t.area}` : t.name)),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
            {account.pendingLinks.length > 0 ? (
              <Row label="Por confirmar">
                La oficina está revisando{" "}
                {account.pendingLinks.length === 1
                  ? "un vínculo"
                  : `${account.pendingLinks.length} vínculos`}{" "}
                más.
              </Row>
            ) : null}
          </Section>

          <Section id="quien" eyebrow="Quién ve qué en el colegio">
            <dl className="m-0 grid grid-cols-1 gap-4 tablet:grid-cols-2 tablet:gap-x-8">
              {WHO_SEES.map((w) => (
                <div key={w.who} className="flex flex-col gap-1 border-t border-line pt-3">
                  <dt>
                    <RecordText>{w.who}</RecordText>
                  </dt>
                  <dd className="m-0">{w.what}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="autorizaciones" eyebrow="Sus autorizaciones">
            {CONSENT_KINDS.filter((k) => consent.cells.some((c) => c.kind === k)).map((kind) => (
              <div key={kind} className="flex flex-col gap-2 border-t border-line pt-3">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="m-0 text-16 font-semibold">{CONSENT_LABEL[kind].title}</h3>
                  {consent.texts[kind] ? (
                    <RecordText>Texto v{consent.texts[kind]!.version}</RecordText>
                  ) : null}
                </div>
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {consent.cells
                    .filter((c) => c.kind === kind)
                    .map((cell) => {
                      const child = consent.children.find((c) => c.id === cell.studentId);
                      return (
                        <li key={cell.studentId} className="flex flex-wrap justify-between gap-x-4">
                          <span>{child?.firstName}</span>
                          <span
                            className={
                              cell.state === "sin_respuesta" || cell.state === "por_renovar"
                                ? "font-medium text-danger"
                                : cell.state === "otorgado"
                                  ? ""
                                  : "text-muted"
                            }
                          >
                            {STATE_WORD[cell.state]}
                            {cell.since ? ` · ${formatDate(cell.since)}` : ""}
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
            {consent.cells.length > 0 ? (
              <TextLink href={`${CONSENT_STEP_PATH}?desde=cuenta`} className="self-start py-3">
                Cambiar mis autorizaciones
              </TextLink>
            ) : null}
            {consent.history.length > 0 ? (
              <details className="border-t border-line pt-3">
                <summary className="min-h-[44px] cursor-pointer py-2 font-medium">
                  Ver el historial ({consent.history.length})
                </summary>
                <ol className="m-0 flex list-none flex-col gap-2 p-0 pt-2">
                  {consent.history.map((h, i) => (
                    <li key={i} className="flex flex-col">
                      <RecordText>
                        {formatDate(h.decided_at)} · texto v{h.version}
                      </RecordText>
                      <span>
                        {DECISION_WORD[h.decision]} · {CONSENT_LABEL[h.kind].title} ·{" "}
                        {h.childFirstName}
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </Section>

          <Section id="avisos" eyebrow="Cómo le avisamos">
            {done === "avisos" ? <Notice>{DONE.avisos}</Notice> : null}
            {error && ERRORS[error] ? <Notice tone="alert">{ERRORS[error]}</Notice> : null}
            <form action={savePreferencesAction} className="flex flex-col gap-4">
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-2 font-medium">Cuando llega un Momento, avísenme por</legend>
                <label className="flex min-h-[44px] items-center gap-3">
                  <input
                    type="radio"
                    name="canal"
                    value="whatsapp"
                    defaultChecked={p.channel === "whatsapp"}
                    disabled={!account.contact.phone}
                    className="size-6 shrink-0 accent-night"
                  />
                  WhatsApp{account.contact.phone ? "" : " (no tenemos su celular)"}
                </label>
                <label className="flex min-h-[44px] items-center gap-3">
                  <input
                    type="radio"
                    name="canal"
                    value="email"
                    defaultChecked={p.channel === "email"}
                    disabled={!account.contact.email}
                    className="size-6 shrink-0 accent-night"
                  />
                  Correo electrónico{account.contact.email ? "" : " (no tenemos su correo)"}
                </label>
              </fieldset>
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-2 font-medium">Horario de silencio</legend>
                <p className="m-0 text-14 text-muted">
                  No le avisamos entre estas horas.
                  {p.quietIsDefault ? " Es el horario del colegio; puede cambiarlo." : ""}
                </p>
                <div className="flex flex-wrap items-end gap-4">
                  <label className="flex flex-col gap-1 text-14">
                    Desde
                    <input
                      type="time"
                      name="desde"
                      required
                      defaultValue={p.quietStart}
                      className={`${field} w-[144px]`}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-14">
                    Hasta
                    <input
                      type="time"
                      name="hasta"
                      required
                      defaultValue={p.quietEnd}
                      className={`${field} w-[144px]`}
                    />
                  </label>
                </div>
                <p className="m-0 text-14 text-muted">
                  Hora de Lima. Si un Momento llega en su silencio, le avisamos cuando termine.
                </p>
              </fieldset>
              <Button type="submit" variant="secondary" className="self-start">
                Guardar cómo le avisamos
              </Button>
            </form>
          </Section>

          <Section id="datos" eyebrow="Sus datos">
            <p className="m-0">
              Puede descargar todo lo que el colegio guarda de usted y de sus hijos en esta
              aplicación: sus datos, los Momentos entregados, sus respuestas y sus autorizaciones.
            </p>
            <form action="/cuenta/datos" method="post" className="flex flex-col gap-2">
              <input type="hidden" name="formato" value="texto" />
              <Button type="submit" className="tablet:w-auto tablet:self-start">
                Descargar mis datos
              </Button>
            </form>
            <form action="/cuenta/datos" method="post">
              <input type="hidden" name="formato" value="json" />
              <Button type="submit" variant="text" className="justify-start">
                Descargar en formato JSON
              </Button>
            </form>
            <Row label="Borrar sus datos">
              Puede pedir que el colegio borre sus datos. La oficina revisa cada pedido y le
              responde; nada se borra sin esa revisión.{" "}
              <TextLink href="/cuenta/eliminar">Pedir que borren mis datos</TextLink>
            </Row>
            {account.requests
              .filter((r) => r.kind === "eliminacion")
              .map((r) => (
                <Row key={r.id} label={`Pedido del ${formatDate(r.requestedAt)}`}>
                  {r.status === "pendiente" && "La oficina aún no lo revisa."}
                  {r.status === "en_proceso" && "La oficina lo está atendiendo."}
                  {r.status === "atendida" && `Atendido el ${formatDate(r.resolvedAt!)}.`}
                  {r.status === "rechazada" && "La oficina le explicó por qué no procede."}
                </Row>
              ))}
          </Section>

          <section className="mt-12 flex flex-col gap-4 bg-night px-6 py-12 text-on-night tablet:px-8 lg:px-12">
            <Eyebrow as="h2" tone="on-night">
              Lo que nunca hacemos
            </Eyebrow>
            <ul className="m-0 flex list-none flex-col gap-3 p-0 font-voice text-24 leading-[1.2] font-medium">
              <li>Mostrar a otra familia algo suyo o de sus hijos.</li>
              <li>Tomar una foto o grabar la voz de su hijo sin su autorización.</li>
              <li>Enviarle un Momento que su tutora no aprobó.</li>
            </ul>
          </section>

          <Section id="sesion" eyebrow="Sesión">
            <form action={signOut}>
              <Button type="submit" variant="secondary" className="w-full tablet:w-auto">
                Cerrar sesión en este dispositivo
              </Button>
            </form>
            <form action={signOutEverywhere}>
              <Button type="submit" variant="text" className="justify-start">
                Cerrar sesión en todos mis dispositivos
              </Button>
            </form>
          </Section>
        </div>
      </main>
    </AccountScreen>
  );
}

/** Staff and students: the session only. A staff member sees their own portal's mark. */
function StaffAccount({ staff }: { staff: StaffActor | null }) {
  const mark = staff
    ? {
        left: <StaffMark team={STAFF_TEAM[staff.role]} decorative />,
        home: homeFor(staff),
        homeLabel: `Staff Paradise · ${STAFF_TEAM[staff.role]} · Inicio`,
      }
    : {};
  return (
    <AccountScreen right="Cuenta" {...mark}>
      <main className="flex flex-col gap-4 pt-8 pb-12 tablet:max-w-[560px] lg:pt-12">
        <Eyebrow as="p">Cuenta</Eyebrow>
        <h1 className="m-0 font-voice text-48 leading-[1.05] font-semibold tracking-[-0.02em]">
          Su sesión.
        </h1>
        <p className="m-0 text-muted">
          Si usa un equipo compartido del colegio, cierre la sesión al terminar.
        </p>
        <form action={signOut}>
          <Button type="submit">Cerrar sesión en este dispositivo</Button>
        </form>
        <form action={signOutEverywhere}>
          <Button type="submit" variant="text" className="justify-start">
            Cerrar sesión en todos mis dispositivos
          </Button>
        </form>
      </main>
    </AccountScreen>
  );
}
