"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { formatSoles } from "@/lib/honest/rules";

import { ActionForm } from "./ActionForm";
import { payAction } from "./actions";

export interface Payable {
  id: string;
  label: string;
  detail: string;
  cents: number;
}

/** Every order that waits for its payment, all marked: one payment for the week. */
export function PayForm({ orders }: { orders: Payable[] }) {
  const [off, setOff] = useState<readonly string[]>([]);
  const chosen = orders.filter((o) => !off.includes(o.id));
  const total = chosen.reduce((sum, o) => sum + o.cents, 0);
  return (
    <ActionForm action={payAction} className="flex flex-col gap-4">
      <ul className="m-0 list-none border-b border-line p-0">
        {orders.map((o) => (
          <li key={o.id} className="border-t border-line">
            <label className="flex min-h-[56px] cursor-pointer items-center gap-4 py-3">
              <input
                type="checkbox"
                name="pedido"
                value={o.id}
                checked={!off.includes(o.id)}
                onChange={(e) =>
                  setOff(e.target.checked ? off.filter((x) => x !== o.id) : [...off, o.id])
                }
                className="size-6 shrink-0 accent-night"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{o.label}</span>
                <span className="text-14 text-muted">{o.detail}</span>
              </span>
              <span className="whitespace-nowrap">{formatSoles(o.cents)}</span>
            </label>
          </li>
        ))}
      </ul>
      <Button type="submit" disabled={chosen.length === 0}>
        {chosen.length === 0 ? "Marque un pedido" : `Pagar ${formatSoles(total)}`}
      </Button>
    </ActionForm>
  );
}
