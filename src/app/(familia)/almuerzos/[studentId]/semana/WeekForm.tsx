"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { TextLink } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { MEAL_LABEL, formatSoles, type Meal } from "@/lib/honest/rules";

import { ActionForm } from "../../ActionForm";
import { placeWeekAction } from "../../actions";

export interface WeekDay {
  menuId: string;
  title: string;
  closes: string;
  href: string;
  /** Prices in céntimos; null when that meal is not offered or is already ordered. */
  lunch: number | null;
  snack: number | null;
  ordered: Meal[];
  combos: { id: string; name: string; detail: string; blocked: boolean }[];
  snacks: { id: string; name: string; blocked: string | null }[];
}

/** One choice per meal and day. The server prices and checks everything again. */
export function WeekForm({ studentId, days }: { studentId: string; days: WeekDay[] }) {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const cost = days.reduce(
    (sum, d) =>
      sum +
      (chosen[`autor:${d.menuId}`] ? (d.lunch ?? 0) : 0) +
      (chosen[`refrigerio:${d.menuId}`] ? (d.snack ?? 0) : 0),
    0,
  );
  const group = (
    key: string,
    legend: string,
    none: string,
    options: { id: string; name: string; detail: string; blocked: boolean }[],
  ) => (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="p-0 pb-2 font-semibold">{legend}</legend>
      <div className="border-b border-line">
        {[{ id: "", name: none, detail: "", blocked: false }, ...options].map((o) => {
          const on = (chosen[key] ?? "") === o.id;
          return (
            <label
              key={o.id}
              className={cn(
                "flex min-h-[48px] items-start gap-4 border-t border-line px-2 py-3 has-[:focus-visible]:outline-2",
                o.blocked ? "cursor-not-allowed" : "cursor-pointer",
                on && "bg-paper",
              )}
            >
              <input
                type="radio"
                name={key}
                value={o.id}
                checked={on}
                disabled={o.blocked}
                onChange={() => setChosen({ ...chosen, [key]: o.id })}
                className="size-6 shrink-0 accent-night"
              />
              <span className="flex min-w-0 flex-col">
                <span className={cn(o.id && "font-medium", o.blocked && "text-muted")}>
                  {o.name}
                </span>
                {o.detail ? <span className="text-14 text-muted">{o.detail}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <ActionForm action={placeWeekAction} className="flex flex-col gap-12">
      <input type="hidden" name="studentId" value={studentId} />
      {days.map((d) => (
        <section
          key={d.menuId}
          aria-label={d.title}
          className="flex flex-col gap-6"
          data-week-day={d.menuId}
        >
          <input type="hidden" name="menu" value={d.menuId} />
          <div>
            <h2 className="m-0 text-20 font-semibold first-letter:uppercase">{d.title}</h2>
            <p className="m-0 text-14 text-muted">Pida hasta el {d.closes}</p>
          </div>
          {d.ordered.map((m) => (
            <p key={m} className="m-0 text-14">
              {MEAL_LABEL[m]}: ya lo pidió.
            </p>
          ))}
          {d.lunch !== null
            ? group(
                `autor:${d.menuId}`,
                `Almuerzo · ${formatSoles(d.lunch)}`,
                "Sin almuerzo",
                d.combos,
              )
            : null}
          {d.snack !== null
            ? group(
                `refrigerio:${d.menuId}`,
                `Refrigerio · ${formatSoles(d.snack)}`,
                "Sin refrigerio",
                d.snacks.map((s) => ({
                  ...s,
                  detail: s.blocked ?? "",
                  blocked: s.blocked !== null,
                })),
              )
            : null}
          <TextLink
            href={d.href}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center self-start"
          >
            {d.lunch !== null ? "Armar el plato de este día" : "Ver lo pedido"}
          </TextLink>
        </section>
      ))}
      <div className="sticky bottom-0 -mx-6 bg-ground px-6 py-4" aria-live="polite">
        <Button type="submit" disabled={cost === 0}>
          {cost === 0 ? "Elija al menos un día" : `Guardar pedidos · ${formatSoles(cost)}`}
        </Button>
      </div>
    </ActionForm>
  );
}
