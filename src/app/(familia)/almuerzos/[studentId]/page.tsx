import Link from "next/link";
import { notFound } from "next/navigation";

import { ButtonLink, Record, TextLink, cn } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { formatDateTime, formatSection, formatShortDate } from "@/lib/format";
import {
  loadLunchChildren,
  loadLunchHome,
  type FamilyMenu,
  type FamilyOrder,
} from "@/lib/honest/family";
import { MEAL_LABEL, STATUS_LABEL, allergenList, formatSoles } from "@/lib/honest/rules";
import { requestClock } from "@/lib/request-clock";

import { LunchPage, Section } from "../parts";
import { PayForm } from "../PayForm";

export const metadata = { title: "Almuerzos y refrigerios" };

/**
 * Honest for one child (docs/HONEST.md): the days with a published menu and what is ordered,
 * then everything that waits for a payment (of every child: the family pays once), then what
 * the school avoids in the child's food.
 */
export default async function LunchHomePage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const { studentId } = await params;
  const children = await loadLunchChildren(actor);
  const child = children.find((c) => c.id === studentId);
  if (!child) notFound();
  const now = (await requestClock()).now();
  const home = await loadLunchHome(actor, children, child.id, now);
  const { restriction } = home;
  const nameOf = (id: string) => children.find((c) => c.id === id)?.firstName ?? "";

  return (
    <LunchPage
      stage={child.stage}
      back={{ href: "/", label: "Inicio" }}
      eyebrow={`Honest by Paradise · ${formatSection(child.section)}`}
      title={`La comida de ${child.firstName}`}
      lead="Elija hoy lo que comerá en el colegio los próximos días."
    >
      {children.length > 1 ? (
        <nav aria-label="Sus hijos" className="-mt-6 flex flex-wrap gap-2">
          {children.map((c) => (
            <Link
              key={c.id}
              href={`/almuerzos/${c.id}`}
              prefetch={false}
              aria-current={c.id === child.id ? "page" : undefined}
              className={cn(
                "inline-flex min-h-[44px] items-center rounded-pill border border-night px-4 text-14 font-medium no-underline",
                c.id === child.id ? "bg-night text-on-night" : "text-night hover:bg-paper",
              )}
            >
              {c.firstName}
            </Link>
          ))}
        </nav>
      ) : null}

      <Section title="Los próximos días">
        {home.menus.length === 0 ? (
          <p className="m-0 border-t border-line py-4 text-muted">
            Todavía no hay menús publicados. Cuando Honest los publique, los verá aquí.
          </p>
        ) : (
          <ul className="m-0 list-none border-b border-line p-0">
            {home.menus.map((m) => (
              <DayRow
                key={m.id}
                menu={m}
                orders={home.orders.filter((o) => o.menuId === m.id)}
                href={`/almuerzos/${child.id}/${m.day}`}
              />
            ))}
          </ul>
        )}
        {home.menus.filter((m) => m.open && !home.orders.some((o) => o.menuId === m.id)).length >
        1 ? (
          <ButtonLink
            href={`/almuerzos/${child.id}/semana`}
            prefetch={false}
            variant="secondary"
            className="mt-6"
          >
            Pedir varios días a la vez
          </ButtonLink>
        ) : null}
      </Section>

      {home.payable.length > 0 ? (
        <Section id="pagar" title="Por pagar">
          <p className="m-0 pb-4 text-muted">
            La cocina prepara solo lo que está pagado al cierre de cada día.
          </p>
          <PayForm
            orders={home.payable.map((o) => ({
              id: o.id,
              label: `${nameOf(o.studentId)}, ${MEAL_LABEL[o.meal].toLowerCase()} del ${formatShortDate(o.day).toLowerCase()}`,
              detail: o.lines.map((l) => l.name).join(", "),
              cents: o.totalCents,
            }))}
          />
        </Section>
      ) : null}

      {home.refunds.length > 0 ? (
        <Section title="Por devolver">
          <ul className="m-0 list-none border-b border-line p-0">
            {home.refunds.map((o) => (
              <li key={o.id} className="flex justify-between gap-4 border-t border-line py-4">
                <span>
                  {MEAL_LABEL[o.meal]} del {formatShortDate(o.day).toLowerCase()}, cancelado
                </span>
                <span className="whitespace-nowrap">{formatSoles(o.totalCents)}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title={`Lo que ${child.firstName} no debe comer`}>
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <p className="m-0">
            {restriction.avoid.length > 0
              ? `Evitamos: ${allergenList(restriction.avoid).toLowerCase()}.`
              : "No ha declarado alergias ni restricciones."}
          </p>
          {restriction.latest?.pending ? (
            <p className="m-0 text-14 text-muted">
              Su última declaración espera la confirmación del colegio. Lo que agregó ya se respeta;
              lo que quitó se sigue evitando hasta entonces.
            </p>
          ) : null}
          {restriction.refused ? (
            <p className="m-0 text-14 text-muted">
              El colegio no confirmó su última declaración: {restriction.refused}
            </p>
          ) : null}
          <TextLink
            href={`/almuerzos/${child.id}/restricciones`}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center self-start"
          >
            {restriction.latest ? "Cambiar" : "Declarar una alergia o restricción"}
          </TextLink>
        </div>
      </Section>
    </LunchPage>
  );
}

function DayRow({ menu, orders, href }: { menu: FamilyMenu; orders: FamilyOrder[]; href: string }) {
  const conflict = orders.some((o) => o.conflict);
  return (
    <li className="border-t border-line">
      <Link
        href={href}
        prefetch={false}
        className="flex min-h-[56px] items-center justify-between gap-4 py-4 text-night no-underline transition-state hover:text-stage-deep"
        data-day={menu.day}
      >
        <span className="flex flex-col gap-1">
          <span className="text-16 font-semibold">{formatShortDate(menu.day)}</span>
          {orders.map((o) => (
            <span key={o.id} className="text-14">
              {MEAL_LABEL[o.meal]}: {STATUS_LABEL[o.status].toLowerCase()}
            </span>
          ))}
          {conflict ? (
            <span className="text-14 text-danger">Tiene un alérgeno restringido. Revíselo.</span>
          ) : null}
          <Record tone="inherit">
            {menu.open
              ? `Pida hasta el ${formatDateTime(menu.closesAt).toLowerCase()}`
              : "Pedidos cerrados"}
          </Record>
        </span>
        <span className="shrink-0 text-[15px] font-medium underline underline-offset-4">
          {orders.length > 0 || !menu.open ? "Ver" : "Elegir"}
          <span className="sr-only"> el menú del {formatShortDate(menu.day)}</span>
        </span>
      </Link>
    </li>
  );
}
