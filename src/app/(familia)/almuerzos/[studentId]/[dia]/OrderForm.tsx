"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import {
  CHOICES,
  KIND_LABEL,
  LUNCH_KINDS,
  MEAL_LABEL,
  formatSoles,
  missingChoice,
  type Meal,
  type ProductKind,
} from "@/lib/honest/rules";

import { ActionForm } from "../../ActionForm";
import { placeOrderAction } from "../../actions";

export interface Choice {
  id: string;
  kind: ProductKind;
  name: string;
  description: string | null;
  ingredients: string;
  /** Why it cannot be chosen: sold out, or an allergen the child must avoid. */
  blocked: string | null;
  contains: string;
}

const HINT: Partial<Record<ProductKind, string>> = {
  base: "Elija una",
  proteina: "Elija una",
  verdura: "Elija de una a tres",
  acompanamiento: "Opcional, hasta dos",
  salsa: "Opcional",
  bebida: "Opcional",
  refrigerio: "Elija uno",
};

/**
 * The meals that are still free that day. A meal counts from the first dish chosen for it;
 * the button says what is missing or what it will cost. The server prices and checks it all
 * again.
 */
export function OrderForm({
  studentId,
  menuId,
  meals,
  products,
  combos,
}: {
  studentId: string;
  menuId: string;
  meals: { meal: Meal; cents: number }[];
  products: Choice[];
  combos: { id: string; name: string; description: string | null; products: string[] }[];
}) {
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const pick = (p: Choice, on: boolean) => {
    const max = CHOICES[p.kind].max;
    const same = products.filter((x) => x.kind === p.kind).map((x) => x.id);
    if (!on) setChosen(chosen.filter((id) => id !== p.id));
    else if (max === 1) setChosen([...chosen.filter((id) => !same.includes(id)), p.id]);
    else if (chosen.filter((id) => same.includes(id)).length < max) setChosen([...chosen, p.id]);
  };
  const kindsIn = (meal: Meal) =>
    products
      .filter((p) => chosen.includes(p.id) && (p.kind === "refrigerio") === (meal === "refrigerio"))
      .map((p) => p.kind);
  const active = meals.filter((m) => kindsIn(m.meal).length > 0);
  const missing =
    active.length === 0
      ? "Elija sus platos"
      : active.map((m) => missingChoice(m.meal, kindsIn(m.meal))).find((x) => x !== null);
  const total = active.reduce((sum, m) => sum + m.cents, 0);

  return (
    <ActionForm action={placeOrderAction} className="flex flex-col gap-12">
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="menuId" value={menuId} />
      {meals.map(({ meal, cents }) => (
        <section key={meal} aria-label={MEAL_LABEL[meal]} className="flex flex-col gap-8">
          <h2 className="m-0 flex items-baseline justify-between gap-4 text-20 font-semibold">
            {MEAL_LABEL[meal]}
            <span className="text-16 font-medium">{formatSoles(cents)}</span>
          </h2>
          {meal === "almuerzo" && combos.length > 0 ? (
            <div role="group" aria-label="Platos de autor">
              <h3 className="m-0 flex items-baseline justify-between gap-4 pb-2 text-16 font-semibold">
                Platos de autor
                <span className="text-14 font-normal text-muted">O arme el suyo abajo</span>
              </h3>
              <ul className="m-0 list-none border-b border-line p-0">
                {combos.map((c) => {
                  const blocked = products.find((p) => c.products.includes(p.id) && p.blocked);
                  const lunch = products
                    .filter((p) => p.kind !== "refrigerio" && chosen.includes(p.id))
                    .map((p) => p.id);
                  const on =
                    lunch.length === c.products.length &&
                    c.products.every((id) => lunch.includes(id));
                  return (
                    <li key={c.id} className="border-t border-line">
                      <button
                        type="button"
                        aria-pressed={on}
                        disabled={Boolean(blocked)}
                        onClick={() =>
                          setChosen([
                            ...chosen.filter((id) => !lunch.includes(id)),
                            ...(on ? [] : c.products),
                          ])
                        }
                        className={cn(
                          "flex min-h-[56px] w-full items-center justify-between gap-4 px-2 py-3 text-left",
                          blocked ? "cursor-not-allowed" : "cursor-pointer",
                          on && "bg-paper",
                        )}
                      >
                        <span className="flex min-w-0 flex-col">
                          <span className={cn("font-medium", blocked && "text-muted")}>
                            {c.name}
                          </span>
                          <span className="text-14 text-muted">
                            {blocked ? `${blocked.name}: ${blocked.blocked}` : c.description}
                          </span>
                        </span>
                        {blocked ? null : (
                          <span className="shrink-0 text-[15px] font-medium underline underline-offset-4">
                            {on ? "Elegido" : "Elegir"}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          {(meal === "almuerzo" ? LUNCH_KINDS : (["refrigerio"] as const)).map((kind) => {
            const options = products.filter((p) => p.kind === kind);
            if (options.length === 0) return null;
            const full = options.filter((p) => chosen.includes(p.id)).length >= CHOICES[kind].max;
            return (
              <fieldset key={kind} className="m-0 min-w-0 border-0 p-0">
                <legend className="flex w-full items-baseline justify-between gap-4 p-0 pb-2">
                  <span className="font-semibold">{KIND_LABEL[kind]}</span>
                  <span className="text-14 text-muted">{HINT[kind]}</span>
                </legend>
                <ul className="m-0 list-none border-b border-line p-0">
                  {options.map((p) => {
                    const on = chosen.includes(p.id);
                    const off = p.blocked !== null || (CHOICES[kind].max > 1 && full && !on);
                    return (
                      <li key={p.id} className="border-t border-line">
                        <label
                          className={cn(
                            "flex min-h-[56px] items-start gap-4 px-2 py-3 has-[:focus-visible]:outline-2",
                            off ? "cursor-not-allowed" : "cursor-pointer",
                            on && "bg-paper",
                          )}
                        >
                          <input
                            type="checkbox"
                            name={meal}
                            value={p.id}
                            checked={on}
                            disabled={off}
                            onChange={(e) => pick(p, e.target.checked)}
                            className="size-6 shrink-0 accent-night"
                          />
                          <span className="flex min-w-0 flex-col">
                            <span className={cn("font-medium", p.blocked && "text-muted")}>
                              {p.name}
                            </span>
                            {p.blocked ? (
                              <span className="text-14 font-medium">{p.blocked}</span>
                            ) : (
                              <span className="text-14 text-muted">
                                {[
                                  p.description,
                                  p.ingredients,
                                  p.contains && `Contiene ${p.contains}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            )}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            );
          })}
        </section>
      ))}
      <div className="sticky bottom-0 -mx-6 bg-ground px-6 py-4" aria-live="polite">
        <Button type="submit" disabled={Boolean(missing)}>
          {missing ? missing.replace(/\.$/, "") : `Guardar pedido · ${formatSoles(total)}`}
        </Button>
      </div>
    </ActionForm>
  );
}
