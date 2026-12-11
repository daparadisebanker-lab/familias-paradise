import { Button } from "@/components/ui";
import { listTextVersions } from "@/lib/admin/texts";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { CONSENT_LABEL } from "@/lib/consent/state";
import { CONSENT_KINDS } from "@/lib/domain/enums";
import { limaDateKey } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { publishTextAction } from "../actions";
import {
  AdminPage,
  Block,
  day,
  Empty,
  Flash,
  Heads,
  input,
  Line,
  Mono,
  one,
  type SearchParams,
} from "../ui";

export const metadata = { title: "Textos de autorización" };

const COLS = "md:grid-cols-[96px_3fr_2fr_1fr]";

/** E1-07: versioned consent texts. A new version in force asks every family again. */
export default async function TextsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const today = limaDateKey((await requestClock()).now());
  const versions = await listTextVersions(actor);

  return (
    <AdminPage
      icon="revision"
      eyebrow="Autorizaciones"
      title="Textos de autorización."
      lead="Cada texto tiene versiones. Las versiones publicadas no se editan: se publica una nueva, y desde su fecha de vigencia se pide a cada familia que la lea y responda otra vez."
    >
      <Flash ok={one(params.ok)} error={one(params.error)} />
      <p
        role="note"
        className="m-0 rounded-block bg-alert-bg p-4 text-14 text-alert-ink md:max-w-[720px]"
      >
        <strong className="font-semibold">Los textos actuales son provisionales.</strong> Están
        pendientes de revisión legal y no son asesoría legal. Deben revisarse y aprobarse antes de
        que entren datos reales de familias.
      </p>

      {CONSENT_KINDS.map((kind) => {
        const rows = versions.filter((v) => v.kind === kind);
        return (
          <Block key={kind} title={CONSENT_LABEL[kind].title} count={rows.length}>
            <Heads labels={["Versión", "Título", "Vigencia", "Vigentes"]} cols={COLS} />
            {rows.length === 0 ? <Empty>Sin versiones.</Empty> : null}
            {rows.map((v) => {
              const inForce = v.effectiveFrom !== null && v.effectiveFrom <= today;
              return (
                <Line key={v.version} cols={COLS} className="md:items-start">
                  <Mono>v{v.version}</Mono>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium">{v.title}</span>
                    <span
                      className={
                        v.legalStatus === "pendiente_revision_legal"
                          ? "text-14 font-medium text-danger"
                          : "text-14 text-muted"
                      }
                    >
                      {v.legalStatus === "pendiente_revision_legal"
                        ? "Pendiente de revisión legal"
                        : "Aprobado por la asesoría legal"}
                    </span>
                    <details>
                      <summary className="min-h-[44px] cursor-pointer py-3 text-14 font-medium underline underline-offset-4">
                        Leer el texto<span className="sr-only"> v{v.version}</span>
                      </summary>
                      <div className="flex flex-col gap-2 pb-2 text-14 whitespace-pre-line">
                        {v.summary ? <p className="m-0 font-medium">{v.summary}</p> : null}
                        <p className="m-0">{v.body}</p>
                      </div>
                    </details>
                  </div>
                  <span className="text-14">
                    {v.effectiveFrom
                      ? `${inForce ? "Desde" : "Desde el"} ${day(v.effectiveFrom)}${inForce ? "" : " (programada)"}`
                      : "Borrador, sin vigencia"}
                    {v.publishedBy ? (
                      <span className="block text-muted">{v.publishedBy}</span>
                    ) : null}
                  </span>
                  <span className="text-14">
                    <span className="md:sr-only">Autorizaciones vigentes: </span>
                    {v.activeGrants}
                  </span>
                </Line>
              );
            })}
          </Block>
        );
      })}

      <Block title="Publicar una versión nueva">
        <form
          action={publishTextAction}
          className="flex flex-col gap-4 border-t border-line pt-4 md:max-w-[720px]"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-14">
              Autorización
              <select name="tipo" required className={input}>
                {CONSENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {CONSENT_LABEL[k].title}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-14">
              Versión
              <input
                name="version"
                required
                pattern="\d{1,3}\.\d{1,3}"
                placeholder="1.1"
                className={input}
              />
            </label>
            <label className="flex flex-col gap-1 text-14">
              Vigente desde (vacío: borrador)
              <input name="vigencia" type="date" className={input} />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-14">
            Título
            <input name="titulo" required minLength={3} maxLength={120} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-14">
            Resumen en una frase (lo que leen primero las familias)
            <input name="resumen" maxLength={240} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-14">
            Texto completo
            <textarea name="cuerpo" required minLength={20} rows={8} className={`${input} py-3`} />
          </label>
          <label className="flex min-h-[44px] items-center gap-2 text-14">
            <input type="checkbox" name="legal" value="si" className="size-6 accent-night" />
            La asesoría legal aprobó este texto
          </label>
          <p className="m-0 text-14 text-muted">
            Al llegar su fecha de vigencia, cada familia verá el texto nuevo y deberá responder de
            nuevo. Hasta que respondan, sigue rigiendo lo que autorizaron antes.
          </p>
          <Button type="submit" variant="secondary" className="self-start">
            Guardar la versión
          </Button>
        </form>
      </Block>
    </AdminPage>
  );
}
