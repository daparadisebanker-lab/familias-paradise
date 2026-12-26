import { notFound } from "next/navigation";

import { Button } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { loadLunchChildren, loadRestriction } from "@/lib/honest/family";
import { ALLERGENS, ALLERGEN_LABEL } from "@/lib/honest/rules";

import { ActionForm } from "../../ActionForm";
import { restrictionAction } from "../../actions";
import { LunchPage } from "../../parts";

export const metadata = { title: "Alergias y restricciones" };

/**
 * What a child must not eat. The boxes start as what is avoided today, so saving without
 * touching them never takes a protection away.
 */
export default async function RestrictionsPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const { studentId } = await params;
  const child = (await loadLunchChildren(actor)).find((c) => c.id === studentId);
  if (!child) notFound();
  const state = await loadRestriction(actor, child.id);
  return (
    <LunchPage
      stage={child.stage}
      back={{ href: `/almuerzos/${child.id}`, label: `La comida de ${child.firstName}` }}
      eyebrow="Alergias y restricciones"
      title={`Lo que ${child.firstName} no debe comer`}
      lead="Marque cada alérgeno. Desde que lo guarda, no podrá elegirse ningún plato que lo contenga. Si quita uno, lo seguimos evitando hasta que el colegio lo confirme con usted."
    >
      <ActionForm action={restrictionAction} className="flex flex-col gap-8">
        <input type="hidden" name="studentId" value={child.id} />
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="p-0 pb-3 font-semibold">Alérgenos</legend>
          <div className="grid grid-cols-1 gap-x-6 border-b border-line min-[360px]:grid-cols-2">
            {ALLERGENS.map((a) => (
              <label
                key={a}
                className="flex min-h-[48px] cursor-pointer items-center gap-3 border-t border-line"
              >
                <input
                  type="checkbox"
                  name="alergeno"
                  value={a}
                  defaultChecked={state.avoid.includes(a)}
                  className="size-6 shrink-0 accent-night"
                />
                {ALLERGEN_LABEL[a]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-2">
          <span className="font-semibold">Algo más que la cocina deba saber</span>
          <span className="text-14 text-muted">
            Opcional. Si es otra alergia, escríbala y hable también con el colegio: aquí solo se
            bloquean los alérgenos de la lista.
          </span>
          <textarea
            name="nota"
            maxLength={200}
            rows={3}
            defaultValue={state.latest?.note ?? ""}
            className="w-full rounded-block border border-night bg-paper p-3 text-16"
          />
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-block bg-paper p-4 text-14">
          <input
            type="checkbox"
            name="acepta"
            value="si"
            required
            className="size-6 shrink-0 accent-night"
          />
          <span>
            Autorizo al colegio a usar este dato de salud solo para preparar la comida de{" "}
            {child.firstName}. Lo ven la oficina del colegio, la administración de Honest y la
            cocina. No aparece en las etiquetas.
          </span>
        </label>
        <Button type="submit">Guardar</Button>
      </ActionForm>
    </LunchPage>
  );
}
