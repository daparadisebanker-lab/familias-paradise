import { Button, Eyebrow, NoDataState, Record as RecordText, TextLink } from "@/components/ui";
import { requireGuardian } from "@/lib/auth/guards";
import { getConsentOverview } from "@/lib/consent/service";
import { CONSENT_LABEL, REQUIRED_KINDS } from "@/lib/consent/state";
import { CONSENT_KINDS } from "@/lib/domain/enums";
import { requestClock } from "@/lib/request-clock";

import { saveConsents } from "../actions";
import { AccountScreen, formatDate, Notice } from "../parts";

export const metadata = { title: "Sus autorizaciones" };

const ERRORS: Record<string, string> = {
  faltan: "Falta responder alguna pregunta. Marque «Sí» o «No» en cada una.",
  datos:
    "Sin la autorización de datos no podemos mostrarle los Momentos de su hijo. Puede volver cuando quiera, o escribir a la oficina si tiene dudas.",
  guardar: "No pudimos guardar sus respuestas. Intente de nuevo en unos minutos.",
};

/**
 * The consent step (E1-07). Shown at first access and whenever a text changes; also
 * reachable from /cuenta to change an answer. Each answer is per child and per kind.
 */
export default async function ConsentStepPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireGuardian();
  const params = await searchParams;
  const from = params.desde === "acceso" ? "acceso" : "cuenta";
  const error = String(params.error ?? "");
  const now = (await requestClock()).now();
  const consent = await getConsentOverview(actor, now);
  const renewing = consent.cells.some((c) => c.state === "por_renovar");

  if (consent.children.length === 0) {
    return (
      <AccountScreen right="Autorizaciones">
        <main className="[&>section]:px-0">
          <NoDataState
            title="Aún no hay un estudiante vinculado a su cuenta."
            action={<TextLink href="/cuenta">Volver a su cuenta</TextLink>}
          >
            Cuando la oficina confirme su vínculo, le pediremos aquí sus autorizaciones.
          </NoDataState>
        </main>
      </AccountScreen>
    );
  }

  const kinds = CONSENT_KINDS.filter((k) => consent.cells.some((c) => c.kind === k));

  return (
    <AccountScreen right="Autorizaciones">
      <main className="grid min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-16">
        <header className="flex flex-col gap-4 pt-8 lg:sticky lg:top-0 lg:self-start lg:pt-12">
          <Eyebrow as="p">{renewing ? "Un texto cambió" : "Antes de empezar"}</Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-[1.05] font-semibold tracking-[-0.02em] text-balance lg:text-60 lg:leading-[1]">
            {renewing ? "Le pedimos que lo lea de nuevo." : "Usted decide qué podemos guardar."}
          </h1>
          <p className="m-0">
            Responda por cada hijo. Puede cambiar cada respuesta cuando quiera desde su cuenta, y el
            cambio rige desde ese momento.
          </p>
          {error && ERRORS[error] ? <Notice tone="alert">{ERRORS[error]}</Notice> : null}
        </header>

        <form action={saveConsents} className="flex min-w-0 flex-col lg:pt-0">
          <input type="hidden" name="desde" value={from} />
          {kinds.map((kind) => {
            const text = consent.texts[kind]!;
            const required = REQUIRED_KINDS.includes(kind);
            return (
              <section
                key={kind}
                aria-labelledby={`k-${kind}`}
                className="flex flex-col gap-4 pt-12"
              >
                <h2
                  id={`k-${kind}`}
                  className="m-0 font-voice text-30 leading-[1.15] font-semibold"
                >
                  {CONSENT_LABEL[kind].title}
                </h2>
                <p className="m-0">{text.summary ?? CONSENT_LABEL[kind].what}</p>
                {required ? (
                  <p className="m-0 text-14 text-muted">
                    Esta autorización es necesaria para usar la aplicación.
                  </p>
                ) : null}
                <details className="border-t border-line pt-3">
                  <summary className="min-h-[44px] cursor-pointer py-2 font-medium">
                    Leer el texto completo
                  </summary>
                  <div className="flex flex-col gap-3 pt-2">
                    <p className="m-0 font-semibold">{text.title}</p>
                    {text.body.split(/\n{2,}/).map((para, i) => (
                      <p key={i} className="m-0 whitespace-pre-line">
                        {para}
                      </p>
                    ))}
                  </div>
                </details>
                <RecordText>
                  Versión {text.version} · desde {formatDate(text.effectiveFrom)}
                  {text.legalStatus === "pendiente_revision_legal"
                    ? " · texto provisional, pendiente de revisión legal"
                    : ""}
                </RecordText>
                {consent.cells
                  .filter((c) => c.kind === kind)
                  .map((cell) => {
                    const child = consent.children.find((c) => c.id === cell.studentId)!;
                    const name = `c:${kind}:${cell.studentId}`;
                    const current =
                      cell.state === "otorgado"
                        ? "si"
                        : cell.state === "denegado" || cell.state === "retirado"
                          ? "no"
                          : null;
                    return (
                      <fieldset
                        key={cell.studentId}
                        className="m-0 flex flex-col gap-1 border-0 border-t border-line p-0 pt-3"
                      >
                        <legend className="float-left w-full pb-1 font-medium">
                          {child.firstName}
                          {cell.state === "por_renovar" ? (
                            <span className="font-normal text-muted">
                              {" "}
                              · antes autorizó la versión {cell.grantedVersion}
                            </span>
                          ) : null}
                        </legend>
                        <div className="clear-both flex flex-wrap gap-x-8">
                          <label className="flex min-h-[44px] items-center gap-3">
                            <input
                              type="radio"
                              name={name}
                              value="si"
                              required
                              defaultChecked={current === "si"}
                              className="size-6 shrink-0 accent-night"
                            />
                            Sí autorizo
                          </label>
                          <label className="flex min-h-[44px] items-center gap-3">
                            <input
                              type="radio"
                              name={name}
                              value="no"
                              defaultChecked={current === "no"}
                              className="size-6 shrink-0 accent-night"
                            />
                            No autorizo
                          </label>
                        </div>
                      </fieldset>
                    );
                  })}
              </section>
            );
          })}
          <div className="flex flex-col gap-3 pt-12 pb-12 tablet:items-start">
            <Button type="submit" className="tablet:w-auto">
              Guardar mis respuestas
            </Button>
            {from === "cuenta" ? (
              <TextLink
                href="/cuenta#autorizaciones"
                className="self-center py-3 tablet:self-start"
              >
                Volver sin cambiar nada
              </TextLink>
            ) : null}
          </div>
        </form>
      </main>
    </AccountScreen>
  );
}
