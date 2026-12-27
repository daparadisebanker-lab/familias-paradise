import { notFound } from "next/navigation";

import { Button } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, formatShortDate } from "@/lib/format";
import {
  DAILY_OFFER,
  KIND_LABEL,
  PRODUCT_KINDS,
  allergenList,
  formatSoles,
} from "@/lib/honest/rules";
import { loadCatalogue, loadMenu } from "@/lib/honest/staff";

import { saveMenuAction, soldOutAction } from "../../../actions";
import {
  Block,
  Empty,
  HonestPage,
  Mono,
  Notice,
  smallButton,
  type SearchParams,
} from "../../../parts";

export const metadata = { title: "Menú" };

/** A draft: choose its dishes and publish. A published menu: mark what ran out. */
export default async function MenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const found = await loadMenu(actor, (await params).id);
  if (!found) notFound();
  const { menu, items } = found;
  const [{ products }, q] = await Promise.all([loadCatalogue(actor), searchParams]);
  const groups = PRODUCT_KINDS.map((kind) => ({
    kind,
    list: products.filter(
      (p) =>
        p.kind === kind &&
        (menu.published ? items.has(p.id) : (p.active && p.inForce) || items.has(p.id)),
    ),
  }));
  const prices = [
    menu.lunchCents && `Almuerzo ${formatSoles(menu.lunchCents)}`,
    menu.snackCents && `Refrigerio ${formatSoles(menu.snackCents)}`,
  ].filter(Boolean);

  return (
    <HonestPage
      icon="calendario"
      eyebrow={menu.published ? "Menú publicado" : "Menú en borrador"}
      title={`Menú del ${formatShortDate(menu.day).toLowerCase()}`}
      lead={`${prices.join(" · ")}. Los pedidos cierran el ${formatDateTime(menu.closesAt).toLowerCase()}`}
    >
      <Notice q={q} />
      {menu.published ? (
        groups.map(({ kind, list }) =>
          list.length === 0 ? null : (
            <Block key={kind} title={KIND_LABEL[kind]}>
              <ul className="m-0 list-none p-0">
                {list.map((p) => {
                  const out = items.get(p.id)!.soldOut;
                  return (
                    <li
                      key={p.id}
                      className="flex min-h-[56px] items-center justify-between gap-4 border-t border-line py-2"
                    >
                      <span>
                        {p.name}
                        {out ? <strong> · Agotado</strong> : null}
                      </span>
                      <form action={soldOutAction}>
                        <input type="hidden" name="menu" value={menu.id} />
                        <input type="hidden" name="producto" value={p.id} />
                        <input type="hidden" name="agotado" value={out ? "no" : "si"} />
                        <button className={smallButton}>
                          {out ? "Hay otra vez" : "Se agotó"}
                          <span className="sr-only">: {p.name}</span>
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            </Block>
          ),
        )
      ) : (
        <form action={saveMenuAction} className="flex flex-col gap-8">
          <input type="hidden" name="menu" value={menu.id} />
          {groups.map(({ kind, list }) => (
            <fieldset key={kind} className="m-0 min-w-0 border-0 p-0">
              <legend className="p-0 pb-3 text-16 font-semibold">
                {KIND_LABEL[kind]}{" "}
                <span className="text-14 font-normal text-muted">
                  · Oferta diaria propuesta: {DAILY_OFFER[kind]}
                </span>
              </legend>
              {list.length === 0 ? <Empty>No hay productos de este tipo.</Empty> : null}
              <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
                {list.map((p) => (
                  <label
                    key={p.id}
                    className="flex min-h-[48px] cursor-pointer items-center gap-3 border-t border-line py-2"
                  >
                    <input
                      type="checkbox"
                      name="producto"
                      value={p.id}
                      defaultChecked={items.has(p.id)}
                      className="size-6 shrink-0 accent-night"
                    />
                    <span className="flex-1">{p.name}</span>
                    <Mono>
                      {p.inForce ? allergenList(p.inForce.allergens) : "Receta sin aprobar"}
                    </Mono>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="flex max-w-[480px] flex-col gap-3">
            <Button type="submit" name="accion" value="publicar">
              Publicar para las familias
            </Button>
            <Button type="submit" name="accion" value="guardar" variant="secondary">
              Guardar sin publicar
            </Button>
          </div>
        </form>
      )}
    </HonestPage>
  );
}
