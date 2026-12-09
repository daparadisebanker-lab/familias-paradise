import { Button, Eyebrow, FamilyScreen, TextLink, TopBar } from "@/components/ui";
import { requireGuardian } from "@/lib/auth/guards";
import { getAccountSummary } from "@/lib/consent/account";

import { requestDeletionAction } from "../actions";
import { field, Notice } from "../parts";

export const metadata = { title: "Pedir que borren sus datos" };

const ERRORS: Record<string, string> = {
  deletion_already_open:
    "Ya tiene un pedido de borrado abierto. La oficina lo está revisando; puede ver su estado en su cuenta.",
  guardar: "No pudimos enviar su pedido. Intente de nuevo en unos minutos.",
};

/** E1-08: a deletion request is a record for the office to review, never an automatic delete. */
export default async function DeletionRequestPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireGuardian();
  const error = String((await searchParams).error ?? "");
  const account = await getAccountSummary(actor);

  return (
    <FamilyScreen>
      <TopBar home="/" right="Cuenta" />
      <main className="flex flex-col gap-6 px-6 pt-8 pb-12">
        <Eyebrow as="p">Sus datos</Eyebrow>
        <h1 className="m-0 font-voice text-48 leading-[1.05] font-semibold tracking-[-0.02em]">
          Pedir que borren sus datos.
        </h1>
        <p className="m-0">
          La oficina revisa cada pedido y le responde por su medio de contacto. Hasta entonces no se
          borra nada. Algunos datos pueden tener que conservarse por un tiempo; si es así, la
          oficina le explicará cuáles y por qué.
        </p>
        <p className="m-0 text-muted">
          Antes de pedirlo, puede{" "}
          <TextLink href="/cuenta#datos">descargar una copia de sus datos</TextLink>.
        </p>
        {error && ERRORS[error] ? <Notice tone="alert">{ERRORS[error]}</Notice> : null}
        <form action={requestDeletionAction} className="flex flex-col gap-6">
          <label className="flex flex-col gap-2">
            <span className="font-medium">¿Qué datos?</span>
            <select name="alcance" defaultValue="todo" className={field}>
              <option value="todo">Los míos y los de todos mis hijos</option>
              {account.children.map((c) => (
                <option key={c.id} value={c.id}>
                  Solo los de {c.firstName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            <span className="font-medium">Nota para la oficina (opcional)</span>
            <textarea
              name="nota"
              maxLength={500}
              rows={4}
              className={`${field} py-3`}
              aria-describedby="nota-ayuda"
            />
            <span id="nota-ayuda" className="text-14 text-muted">
              Hasta 500 caracteres. No escriba datos de salud ni de otras personas.
            </span>
          </label>
          <Button type="submit">Enviar el pedido a la oficina</Button>
          <TextLink href="/cuenta#datos" className="self-center py-3">
            Volver sin enviar
          </TextLink>
        </form>
      </main>
    </FamilyScreen>
  );
}
