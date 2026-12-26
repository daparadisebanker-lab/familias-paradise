import { notFound } from "next/navigation";

import { Button } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { KIND_LABEL, allergenList } from "@/lib/honest/rules";
import { loadCatalogue } from "@/lib/honest/staff";

import { productActiveAction, publishRecipeAction } from "../../../actions";
import { HonestPage, Notice, input, smallButton, type SearchParams } from "../../../parts";

export const metadata = { title: "Receta" };

/** One dish's recipe, per portion. Saving publishes a new version; past orders keep theirs. */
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
          ? "Escriba la cantidad de cada ingrediente por porción. Sin receta no puede estar en un menú."
          : `Contiene: ${allergenList(product.allergens).toLowerCase() || "ningún alérgeno de la lista"}. Los pedidos ya hechos conservan la receta con que se pidieron.`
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
          <Button type="submit">Publicar receta</Button>
        </div>
      </form>
    </HonestPage>
  );
}
