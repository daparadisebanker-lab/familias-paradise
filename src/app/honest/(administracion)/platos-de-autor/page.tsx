import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { CHOICES, KIND_LABEL, LUNCH_KINDS } from "@/lib/honest/rules";
import { loadCatalogue, loadCombos, type Product, type StaffCombo } from "@/lib/honest/staff";

import { saveComboAction } from "../../actions";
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

export const metadata = { title: "Platos de autor" };

/**
 * Whole lunches chosen in advance. A family sees one only when the nutrition team has
 * reviewed it and every dish is on that day's menu.
 */
export default async function CombosPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const [combos, { products }, q] = await Promise.all([
    loadCombos(actor),
    loadCatalogue(actor),
    searchParams,
  ]);
  const offered = products.filter((p) => p.active && p.inForce);
  const nameOf = new Map(products.map((p) => [p.id, p.name]));
  return (
    <HonestPage
      icon="telar"
      eyebrow="Platos de autor"
      title="Almuerzos ya combinados"
      lead="Las familias ven un plato de autor cuando el equipo nutricional lo evaluó y todos sus platos están en el menú del día."
    >
      <Notice q={q} />
      <Block title="En la carta" count={combos.length}>
        {combos.length === 0 ? <Empty>Todavía no hay.</Empty> : null}
        {combos.map((c) => (
          <details key={c.id} className="border-t border-line">
            <summary className="flex min-h-[56px] cursor-pointer flex-wrap items-center justify-between gap-x-4 py-2">
              <span>
                <span className="font-semibold underline underline-offset-4">{c.name}</span>
                <span className="block text-14 text-muted">
                  {c.products.map((id) => nameOf.get(id)).join(", ")}
                </span>
              </span>
              <Mono>{c.reviewed ? "Evaluado" : "Falta evaluar"}</Mono>
            </summary>
            <ComboForm products={offered} combo={c} />
          </details>
        ))}
        <details className="border-y border-line">
          <summary className="flex min-h-[48px] cursor-pointer items-center py-2 font-semibold underline underline-offset-4">
            Crear un plato de autor
          </summary>
          <ComboForm products={offered} />
        </details>
      </Block>
    </HonestPage>
  );
}

function ComboForm({ products, combo: c }: { products: Product[]; combo?: StaffCombo }) {
  return (
    <form action={saveComboAction} className="flex flex-col gap-4 pt-2 pb-6">
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <div className="flex flex-wrap gap-3">
        <Field label="Nombre" className="w-[240px]">
          <input
            name="nombre"
            required
            minLength={2}
            maxLength={60}
            defaultValue={c?.name}
            className={input}
          />
        </Field>
        <Field label="Descripción (opcional)" className="w-[400px] max-w-full">
          <input
            name="descripcion"
            maxLength={160}
            defaultValue={c?.description ?? ""}
            className={input}
          />
        </Field>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {LUNCH_KINDS.flatMap((kind) => {
          const list = products.filter((p) => p.kind === kind);
          const used = list.filter((p) => c?.products.includes(p.id));
          const { min, max } = CHOICES[kind];
          return Array.from({ length: max }, (_, i) => (
            <Field
              key={`${kind}${i}`}
              label={`${KIND_LABEL[kind]}${max > 1 ? ` ${i + 1}` : ""}${i < min ? "" : " (opcional)"}`}
            >
              <select
                name="producto"
                required={i < min}
                defaultValue={used[i]?.id ?? ""}
                className={input}
              >
                <option value="">Sin elegir</option>
                {list.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          ));
        })}
      </div>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          name="evaluado"
          value="si"
          defaultChecked={c?.reviewed}
          className="size-6 shrink-0 accent-night"
        />
        El equipo nutricional evaluó esta combinación
      </label>
      <button className={`${smallButton} self-start`}>
        Guardar{c ? <span className="sr-only"> {c.name}</span> : null}
      </button>
    </form>
  );
}
