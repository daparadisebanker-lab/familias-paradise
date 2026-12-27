import { notFound } from "next/navigation";

import { TextLink } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { formatDateTime, formatLongDate } from "@/lib/format";
import { loadLunchChildren, loadLunchWeek } from "@/lib/honest/family";
import { requestClock } from "@/lib/request-clock";

import { LunchPage, choiceOf } from "../../parts";
import { WeekForm } from "./WeekForm";

export const metadata = { title: "Pedir varios días" };

/**
 * Several days at once: a signature dish and a snack for each open day. A lunch chosen dish
 * by dish is still made on the day's own page.
 */
export default async function LunchWeekPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const { studentId } = await params;
  const child = (await loadLunchChildren(actor)).find((c) => c.id === studentId);
  if (!child) notFound();
  const days = await loadLunchWeek(actor, child.id, (await requestClock()).now());
  const home = `/almuerzos/${child.id}`;
  return (
    <LunchPage
      stage={child.stage}
      back={{ href: home, label: `La comida de ${child.firstName}` }}
      eyebrow="Honest by Paradise"
      title={`Varios días para ${child.firstName}`}
      lead="Elija un plato de autor y un refrigerio para cada día. Puede dejar días sin pedir."
    >
      {days.length === 0 ? (
        <p className="m-0 text-muted">
          No hay días abiertos para pedir. <TextLink href={home}>Volver</TextLink>
        </p>
      ) : (
        <WeekForm
          studentId={child.id}
          days={days.map((d) => {
            const products = d.products.map((p) => choiceOf(p, d.avoid));
            const has = (meal: string) => d.orders.some((o) => o.meal === meal);
            return {
              menuId: d.menu.id,
              title: formatLongDate(d.menu.day),
              closes: formatDateTime(d.menu.closesAt).toLowerCase(),
              href: `${home}/${d.menu.day}`,
              lunch: d.menu.lunchCents === null || has("almuerzo") ? null : d.menu.lunchCents,
              snack: d.menu.snackCents === null || has("refrigerio") ? null : d.menu.snackCents,
              ordered: d.orders.map((o) => o.meal),
              combos: d.combos.map((c) => {
                const bad = products.find((p) => c.products.includes(p.id) && p.blocked);
                return {
                  id: c.id,
                  name: c.name,
                  detail: bad ? `${bad.name}: ${bad.blocked}` : (c.description ?? ""),
                  blocked: Boolean(bad),
                };
              }),
              snacks: products
                .filter((p) => p.kind === "refrigerio")
                .map((p) => ({ id: p.id, name: p.name, blocked: p.blocked })),
            };
          })}
        />
      )}
    </LunchPage>
  );
}
