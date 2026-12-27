"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { honestErrorCode } from "@/lib/honest/errors";
import { cancelOrder } from "@/lib/honest/family";
import { parseSoles } from "@/lib/honest/rules";
import {
  advanceInput,
  advanceOrders,
  confirmPayment,
  createMenu,
  createProduct,
  ingredientInput,
  productInput,
  recordStep,
  publishRecipe,
  refundOrder,
  saveCombo,
  saveIngredient,
  saveMenuItems,
  setProductActive,
  setSoldOut,
  startProduction,
  substituteLine,
} from "@/lib/honest/staff";
import { log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

/**
 * Honest's staff writes: the role is checked here and again by the database, then back to
 * the page with a short code (parts.tsx turns it into a sentence). No raw message travels.
 */
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const all = (form: FormData, key: string) => form.getAll(key).map(String);
const backTo = (form: FormData, fallback: string) => {
  const v = str(form, "volver");
  return /^\/honest(?:[/?#]|$)/.test(v) ? v : fallback;
};
function withParams(back: string, params: Record<string, string>) {
  const [path, hash] = back.split("#");
  const url = new URL(path!, "http://x");
  for (const k of ["ok", "error", "detalle"]) url.searchParams.delete(k);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return `${url.pathname}${url.search}${hash ? `#${hash}` : ""}`;
}

type Done = { ok: string; detalle?: string; to?: string };
async function run(back: string, fn: (now: Date) => Promise<Done>): Promise<never> {
  const now = (await requestClock()).now();
  let to: string;
  try {
    const { to: next, ...params } = await fn(now);
    to = withParams(next ?? back, params);
  } catch (error) {
    const code = error instanceof z.ZodError ? "datos" : honestErrorCode(error);
    log.warn("honest.action_failed", { errorCode: code });
    to = withParams(back, { error: code });
  }
  redirect(to);
}

export async function startProductionAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestKitchen);
  return run(backTo(form, "/honest"), async (now) => {
    const r = await startProduction(actor, str(form, "menu"), now);
    return { ok: "produccion", detalle: `${r.started}-${r.held}-${r.unpaid}` };
  });
}

export async function advanceAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honest);
  return run(backTo(form, "/honest"), async (now) => {
    const input = advanceInput.parse({
      orders: all(form, "pedido"),
      to: str(form, "paso"),
      reason: str(form, "motivo"),
    });
    return { ok: input.to, detalle: String(await advanceOrders(actor, input, now)) };
  });
}

export async function cancelOrderAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const id = str(form, "pedido");
  return run(`/honest/pedidos/${id}`, async (now) => {
    await cancelOrder(actor, id, now, str(form, "motivo"));
    return { ok: "cancelado" };
  });
}

export async function substituteAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  return run(`/honest/pedidos/${str(form, "pedido")}`, async (now) => {
    await substituteLine(
      actor,
      { line: str(form, "linea"), product: str(form, "producto"), reason: str(form, "motivo") },
      now,
    );
    return { ok: "cambio" };
  });
}

export async function confirmPaymentAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  return run("/honest/pagos", async (now) => {
    await confirmPayment(
      actor,
      {
        payment: str(form, "pago"),
        // What was counted at the counter; the database compares it with the payment.
        amountCents: parseSoles(str(form, "monto")) ?? 0,
        reference: str(form, "operacion"),
      },
      now,
    );
    return { ok: "pago" };
  });
}

export async function refundAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  return run("/honest/pagos", async (now) => {
    await refundOrder(actor, str(form, "pedido"), str(form, "operacion"), now);
    return { ok: "reembolso" };
  });
}

export async function createMenuAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  return run("/honest/menus", async (now) => {
    const id = await createMenu(
      actor,
      {
        day: str(form, "dia"),
        closeDay: str(form, "cierre_dia"),
        closeTime: str(form, "cierre_hora"),
        lunch: str(form, "almuerzo"),
        snack: str(form, "refrigerio"),
        lunchLimit: str(form, "limite_almuerzo"),
        snackLimit: str(form, "limite_refrigerio"),
      },
      now,
    );
    return { ok: "menu", to: `/honest/menus/${id}` };
  });
}

export async function saveMenuAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const id = str(form, "menu");
  const publish = str(form, "accion") === "publicar";
  return run(`/honest/menus/${id}`, async () => {
    await saveMenuItems(actor, id, all(form, "producto"), publish);
    return { ok: publish ? "publicado" : "platos" };
  });
}

export async function soldOutAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const id = str(form, "menu");
  return run(`/honest/menus/${id}`, async () => {
    const out = str(form, "agotado") === "si";
    await setSoldOut(actor, id, str(form, "producto"), out);
    return { ok: out ? "agotado" : "disponible" };
  });
}

export async function createProductAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  return run("/honest/productos", async () => {
    const id = await createProduct(
      actor,
      productInput.parse({
        kind: str(form, "tipo"),
        name: str(form, "nombre"),
        description: str(form, "descripcion"),
      }),
    );
    return { ok: "producto", to: `/honest/productos/${id}` };
  });
}

export async function productActiveAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const id = str(form, "producto");
  return run(`/honest/productos/${id}`, async () => {
    await setProductActive(actor, id, str(form, "activo") === "si");
    return { ok: "guardado" };
  });
}

export async function publishRecipeAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const id = str(form, "producto");
  return run(`/honest/productos/${id}`, async (now) => {
    const items = [...form.entries()].flatMap(([key, value]) => {
      const v = String(value).trim().replace(",", ".");
      return key.startsWith("i:") && v !== "" && Number(v) !== 0
        ? [{ ingredient_id: key.slice(2), quantity: Number(v) }]
        : [];
    });
    await publishRecipe(actor, { product: id, items }, now);
    return { ok: "receta" };
  });
}

export async function recordStepAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  return run(`/honest/productos/${str(form, "producto")}`, async (now) => {
    const step = str(form, "paso");
    await recordStep(
      actor,
      {
        recipe: str(form, "receta"),
        step,
        note: str(form, "nota"),
        cost: str(form, "costo"),
        portions: str(form, "rinde"),
      },
      now,
    );
    return { ok: step === "6" ? "en_carta" : "paso" };
  });
}

export async function saveComboAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  return run("/honest/platos-de-autor", async (now) => {
    await saveCombo(
      actor,
      {
        id: str(form, "id") || null,
        name: str(form, "nombre"),
        description: str(form, "descripcion"),
        products: all(form, "producto").filter(Boolean),
        reviewed: str(form, "evaluado") === "si",
      },
      now,
    );
    return { ok: "autor" };
  });
}

export async function saveIngredientAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  return run("/honest/productos#ingredientes", async () => {
    await saveIngredient(
      actor,
      ingredientInput.parse({
        id: str(form, "id") || undefined,
        name: str(form, "nombre"),
        unit: str(form, "unidad"),
        allergens: all(form, "alergeno"),
      }),
    );
    return { ok: "ingrediente" };
  });
}
