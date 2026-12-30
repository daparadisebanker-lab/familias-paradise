"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { GuardianActor } from "@/lib/auth/guards";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { honestErrorCode, honestErrorCopy } from "@/lib/honest/errors";
import {
  cancelOrder,
  declareRestriction,
  orderInput,
  placeOrders,
  placeWeek,
  restrictionInput,
  settleDemoPayment,
  startPayment,
  weekInput,
} from "@/lib/honest/family";
import { log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

export type LunchState = { error: string | null };

/**
 * Every family write on Honest: the guardian is checked again here and by the database, and
 * a refusal comes back as a sentence. `to` runs outside the try (redirect throws).
 */
async function run(
  event: string,
  fn: (actor: GuardianActor, now: Date) => Promise<string | null>,
): Promise<LunchState> {
  const actor = await requireConsentedGuardian();
  let to: string | null;
  try {
    to = await fn(actor, (await requestClock()).now());
  } catch (error) {
    if (error instanceof z.ZodError) return { error: "Revise los datos e intente de nuevo." };
    const code = honestErrorCode(error);
    log.warn(event, { errorCode: code });
    return { error: honestErrorCopy(code) };
  }
  if (to) redirect(to);
  refresh();
  return { error: null };
}

const all = (form: FormData, key: string) => form.getAll(key).map(String);

export async function placeOrderAction(_: LunchState, form: FormData): Promise<LunchState> {
  return run("honest.order_failed", async (actor, now) => {
    const d = orderInput.parse({
      studentId: form.get("studentId"),
      menuId: form.get("menuId"),
      lunch: all(form, "almuerzo"),
      snack: all(form, "refrigerio"),
    });
    await placeOrders(actor, d, now);
    return `/almuerzos/${d.studentId}#pagar`;
  });
}

export async function placeWeekAction(_: LunchState, form: FormData): Promise<LunchState> {
  return run("honest.week_failed", async (actor, now) => {
    const pick = (key: string) => String(form.get(key) ?? "") || null;
    const d = weekInput.parse({
      studentId: form.get("studentId"),
      days: all(form, "menu")
        .map((id) => ({ menuId: id, combo: pick(`autor:${id}`), snack: pick(`refrigerio:${id}`) }))
        .filter((x) => x.combo || x.snack),
    });
    await placeWeek(actor, d, now);
    return `/almuerzos/${d.studentId}#pagar`;
  });
}

export async function cancelOrderAction(_: LunchState, form: FormData): Promise<LunchState> {
  return run("honest.cancel_failed", async (actor, now) => {
    await cancelOrder(actor, String(form.get("orderId")), now);
    return null;
  });
}

export async function payAction(_: LunchState, form: FormData): Promise<LunchState> {
  const orders = all(form, "pedido");
  if (orders.length === 0) return { error: "Marque al menos un pedido." };
  return run("honest.payment_failed", async (actor, now) => {
    return `/almuerzos/pago/${await startPayment(actor, orders, now)}`;
  });
}

export async function demoPaymentAction(_: LunchState, form: FormData): Promise<LunchState> {
  return run("honest.demo_payment_failed", async (actor, now) => {
    await settleDemoPayment(
      actor,
      String(form.get("paymentId")),
      form.get("resultado") === "aprobado",
      now,
    );
    return null;
  });
}

export async function restrictionAction(_: LunchState, form: FormData): Promise<LunchState> {
  if (form.get("acepta") !== "si")
    return { error: "Para guardarlo necesitamos su autorización: márquela antes de guardar." };
  return run("honest.restriction_failed", async (actor, now) => {
    const d = restrictionInput.parse({
      studentId: form.get("studentId"),
      allergens: all(form, "alergeno"),
      note: form.get("nota") ?? "",
      accepted: true,
    });
    await declareRestriction(actor, d, now);
    return `/almuerzos/${d.studentId}`;
  });
}
