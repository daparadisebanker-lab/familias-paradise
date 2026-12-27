import { notFound } from "next/navigation";

import { Button } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatShortDate } from "@/lib/format";
import { COST_STEP, KIND_LABEL, RECIPE_STEPS, allergenList, formatSoles } from "@/lib/honest/rules";
import { loadCatalogue, type Product } from "@/lib/honest/staff";

import { productActiveAction, publishRecipeAction, recordStepAction } from "../../../actions";
import {
  Block,
  Field,
  HonestPage,
  Mono,
  Notice,
  darkButton,
  input,
  smallButton,
  type SearchParams,
} from "../../../parts";

export const metadata = { title: "Receta" };

/**
 * One dish: the way of its newest recipe to the menu, then the recipe per portion. Saving
 * writes a new version, which replaces the one in force once its six steps are recorded.
 */
export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const [{ id }, q, { products, ingredients }] = await Promise.all([
    params,
    searchParams,
    loadCatalogue(actor),
  ]);
  const product = products.find((p) => p.id === id);
  if (!product) notFound();
  const used = new Map(product.recipe.map((r) => [r.ingredientId, r.quantity]));
  const unit = { g: "g", ml: "ml", unidad: "unid." } as Record<string, string>;
  return (
    <HonestPage
      icon="borrador"
      eyebrow={`${KIND_LABEL[product.kind]} · ${product.version ? `Receta ${product.version}` : "Sin receta"}`}
      title={product.name}
      lead={
        product.version === 0
          ? "Escriba la cantidad de cada ingrediente por porción. Después registre su aprobación."
          : `Contiene: ${allergenList(product.allergens).toLowerCase() || "ningún alérgeno de la lista"}. ${
              product.inForce?.version === product.version
                ? "Está aprobada para la carta."
                : product.inForce
                  ? `Mientras se aprueba, las familias siguen pidiendo la receta ${product.inForce.version}.`
                  : "Todavía no puede estar en un menú."
            }`
      }
      aside={
        <form action={productActiveAction}>
          <input type="hidden" name="producto" value={product.id} />
          <input type="hidden" name="activo" value={product.active ? "no" : "si"} />
          <button className={smallButton}>
            {product.active ? "Retirar de los menús" : "Volver a ofrecer"}
          </button>
        </form>
      }
    >
      <Notice q={q} />
      {product.recipeId ? <Process product={product} /> : null}
      <form action={publishRecipeAction} className="flex flex-col gap-6">
        <input type="hidden" name="producto" value={product.id} />
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="p-0 pb-3 text-16 font-semibold">Por porción</legend>
          <div className="grid grid-cols-1 gap-x-12 border-b border-line md:grid-cols-2">
            {ingredients.map((i) => (
              <label
                key={i.id}
                className="flex min-h-[56px] items-center gap-3 border-t border-line py-1"
              >
                <span className="flex flex-1 flex-col">
                  <span className={used.has(i.id) ? "font-semibold" : undefined}>{i.name}</span>
                  {i.allergens.length ? (
                    <span className="text-14 text-muted">{allergenList(i.allergens)}</span>
                  ) : null}
                </span>
                <span className="w-[88px]">
                  <input
                    name={`i:${i.id}`}
                    inputMode="decimal"
                    defaultValue={used.get(i.id) ?? ""}
                    className={input}
                  />
                </span>
                <span className="w-[40px] text-14 text-muted">{unit[i.unit]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="max-w-[480px]">
          <Button type="submit">
            {product.version ? "Guardar como nueva versión" : "Guardar receta"}
          </Button>
        </div>
      </form>
    </HonestPage>
  );
}

/** The six sign-offs in order; the next one is a small form. The seventh is production. */
function Process({ product: p }: { product: Product }) {
  const next = p.steps.length + 1;
  return (
    <Block title={`Camino a la carta · ${p.steps.length} de 6`}>
      <ol className="m-0 list-none border-b border-line p-0" data-steps>
        {RECIPE_STEPS.map((s, i) => {
          const step = i + 1;
          const done = p.steps[i];
          return (
            <li key={step} className="flex flex-col gap-3 border-t border-line py-3">
              <div className="grid gap-x-4 gap-y-1 md:grid-cols-[24px_1fr_260px]">
                <span className="hidden tabular-nums md:block">{step}</span>
                <span>
                  <strong>{s.who}</strong>. {s.what}.
                  {done?.costCents ? (
                    <span className="block text-14 text-muted">
                      {formatSoles(done.costCents)} por porción · rinde {done.portions}
                    </span>
                  ) : null}
                  {done?.note ? (
                    <span className="block text-14 text-muted">{done.note}</span>
                  ) : null}
                </span>
                <Mono>
                  {done
                    ? `Registrado${done.by ? ` por ${done.by}` : ""} · ${formatShortDate(done.at).toLowerCase()}`
                    : "Pendiente"}
                </Mono>
              </div>
              {step === next ? (
                <form action={recordStepAction} className="flex flex-wrap items-end gap-3 md:pl-8">
                  <input type="hidden" name="producto" value={p.id} />
                  <input type="hidden" name="receta" value={p.recipeId!} />
                  <input type="hidden" name="paso" value={step} />
                  {step === COST_STEP ? (
                    <>
                      <Field label="Costo por porción (S/)" className="w-[180px]">
                        <input name="costo" required inputMode="decimal" className={input} />
                      </Field>
                      <Field label="Porciones que rinde" className="w-[180px]">
                        <input name="rinde" required inputMode="numeric" className={input} />
                      </Field>
                    </>
                  ) : null}
                  <Field label="Nota (opcional)" className="w-[320px] max-w-full">
                    <input name="nota" maxLength={200} className={input} />
                  </Field>
                  <button className={darkButton}>
                    Registrar paso {step}
                    <span className="sr-only">: {s.who}</span>
                  </button>
                </form>
              ) : null}
            </li>
          );
        })}
        <li className="grid gap-x-4 gap-y-1 border-t border-line py-3 md:grid-cols-[24px_1fr_260px]">
          <span className="hidden tabular-nums md:block">7</span>
          <span>
            <strong>Producción</strong>. Ejecuta la receta estandarizada.
          </span>
          <Mono>{next > 6 ? "En la carta" : "Cuando se apruebe"}</Mono>
        </li>
      </ol>
    </Block>
  );
}
