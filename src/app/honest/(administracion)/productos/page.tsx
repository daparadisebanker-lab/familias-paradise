import Link from "next/link";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import {
  ALLERGENS,
  ALLERGEN_LABEL,
  KIND_LABEL,
  PRODUCT_KINDS,
  allergenList,
} from "@/lib/honest/rules";
import { loadCatalogue, type Ingredient } from "@/lib/honest/staff";

import { createProductAction, saveIngredientAction } from "../../actions";
import {
  Block,
  Empty,
  Field,
  HonestPage,
  Mono,
  Notice,
  input,
  smallButton,
  type SearchParams,
} from "../../parts";

export const metadata = { title: "Productos" };

/**
 * Dishes and ingredients. Allergens belong to the ingredient; a dish has those of its
 * recipe, so nobody types them twice.
 */
export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const [{ products, ingredients }, q] = await Promise.all([loadCatalogue(actor), searchParams]);
  return (
    <HonestPage
      icon="borrador"
      eyebrow="Productos"
      title="Platos e ingredientes"
      lead="Los alérgenos se marcan en cada ingrediente. Cada plato lleva los de su receta y entra a la carta cuando se aprueba."
    >
      <Notice q={q} />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        {PRODUCT_KINDS.map((kind) => {
          const list = products.filter((p) => p.kind === kind);
          return (
            <Block key={kind} title={KIND_LABEL[kind]} count={list.length}>
              {list.length === 0 ? <Empty>Todavía no hay.</Empty> : null}
              <ul className="m-0 list-none p-0">
                {list.map((p) => (
                  <li key={p.id} className="border-t border-line">
                    <Link
                      href={`/honest/productos/${p.id}`}
                      prefetch={false}
                      className="flex min-h-[48px] items-center justify-between gap-4 py-2 text-night no-underline hover:bg-paper"
                    >
                      <span className="underline underline-offset-4">{p.name}</span>
                      <Mono>
                        {p.version === 0
                          ? "Sin receta"
                          : !p.active
                            ? "Retirado"
                            : p.inForce
                              ? allergenList(p.inForce.allergens)
                              : `En desarrollo · ${p.steps.length} de 6`}
                      </Mono>
                    </Link>
                  </li>
                ))}
              </ul>
            </Block>
          );
        })}
      </div>
      <Block title="Nuevo plato">
        <form
          action={createProductAction}
          className="flex flex-wrap items-end gap-3 border-t border-line pt-4"
        >
          <Field label="Tipo" className="w-[180px]">
            <select name="tipo" className={input}>
              {PRODUCT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nombre" className="w-[240px]">
            <input name="nombre" required minLength={2} maxLength={60} className={input} />
          </Field>
          <Field label="Descripción (opcional)" className="w-[320px] max-w-full">
            <input name="descripcion" maxLength={160} className={input} />
          </Field>
          <button className={smallButton}>Crear y escribir su receta</button>
        </form>
      </Block>
      <Block id="ingredientes" title="Ingredientes" count={ingredients.length}>
        {ingredients.map((i) => (
          <details key={i.id} className="border-t border-line">
            <summary className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 py-2">
              <span className="underline underline-offset-4">{i.name}</span>
              <Mono>
                {i.unit}
                {i.allergens.length ? ` · ${allergenList(i.allergens)}` : ""}
              </Mono>
            </summary>
            <IngredientForm ingredient={i} />
          </details>
        ))}
        <details className="border-y border-line">
          <summary className="flex min-h-[48px] cursor-pointer items-center py-2 font-semibold underline underline-offset-4">
            Agregar un ingrediente
          </summary>
          <IngredientForm />
        </details>
      </Block>
    </HonestPage>
  );
}

function IngredientForm({ ingredient: i }: { ingredient?: Ingredient }) {
  return (
    <form action={saveIngredientAction} className="flex flex-col gap-4 pt-2 pb-6">
      {i ? (
        <>
          <input type="hidden" name="id" value={i.id} />
          <input type="hidden" name="unidad" value={i.unit} />
        </>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Field label="Nombre" className="w-[240px]">
          <input
            name="nombre"
            required
            minLength={2}
            maxLength={60}
            defaultValue={i?.name}
            className={input}
          />
        </Field>
        {i ? null : (
          <Field label="Se mide en" className="w-[160px]">
            <select name="unidad" className={input}>
              <option value="g">gramos</option>
              <option value="ml">mililitros</option>
              <option value="unidad">unidades</option>
            </select>
          </Field>
        )}
      </div>
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="p-0 pb-2 text-14 font-medium">Contiene</legend>
        <div className="flex flex-wrap gap-x-6">
          {ALLERGENS.map((a) => (
            <label key={a} className="flex min-h-[44px] cursor-pointer items-center gap-2 text-14">
              <input
                type="checkbox"
                name="alergeno"
                value={a}
                defaultChecked={i?.allergens.includes(a)}
                className="size-6 accent-night"
              />
              {ALLERGEN_LABEL[a]}
            </label>
          ))}
        </div>
      </fieldset>
      <button className={`${smallButton} self-start`}>
        Guardar{i ? <span className="sr-only"> {i.name}</span> : null}
      </button>
    </form>
  );
}
