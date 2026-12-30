import { errorCode } from "@/lib/log";

/** Database refusals (1101–1103) in the words the person reads. */
const COPY: Record<string, string> = {
  honest_orders_closed: "Los pedidos para ese día ya cerraron.",
  honest_menu_not_open: "Ese menú no está publicado.",
  honest_product_unavailable: "Un plato que eligió ya no está disponible. Elija otro.",
  honest_choice_invalid: "Revise su elección: falta un plato o hay uno de más.",
  honest_order_exists: "Ya hay un pedido pagado para esa comida. Cancélelo antes de hacer otro.",
  honest_menu_full: "Ya no quedan porciones para ese día.",
  honest_allergen_conflict: "Ese plato tiene un alérgeno restringido para este estudiante.",
  honest_student_inactive: "Este estudiante no tiene matrícula activa.",
  honest_changes_closed: "Ya no se puede cambiar este pedido desde aquí.",
  honest_order_not_payable: "Uno de esos pedidos ya no se puede pagar. Revise la lista.",
  honest_payment_void: "Ese pago quedó sin efecto. La familia debe pedir uno nuevo.",
  honest_amount_mismatch: "El monto no coincide con el del pago.",
  honest_reference_used: "Ese número de operación ya se usó en otro pago.",
  honest_reason_required: "Escriba el motivo o el número de operación.",
  honest_restriction_not_pending: "Esa declaración ya fue revisada.",
  honest_orders_still_open: "Los pedidos de ese día siguen abiertos.",
  honest_not_school_day: "Ese día no hay clases.",
  honest_menu_closes_late: "El cierre debe ser antes de que termine el día del menú.",
  honest_menu_incomplete:
    "Faltan platos: el almuerzo necesita base, proteína y verdura; el refrigerio, al menos uno.",
  honest_product_without_recipe:
    "Hay un plato sin receta aprobada. Quítelo del menú o complete su aprobación.",
  honest_menu_published: "El menú ya está publicado: puede marcar platos agotados, no quitarlos.",
  honest_recipe_empty: "La receta necesita al menos un ingrediente.",
  honest_recipe_step_order: "Ese paso ya se registró o falta uno anterior.",
  honest_recipe_cost_required: "Escriba el costo por porción y cuántas porciones rinde.",
  honest_invalid_transition: "El pedido cambió mientras tanto. Vuelva a cargar la página.",
  forbidden: "Su rol no permite hacer eso.",
  "23505": "Ya existe un registro con ese dato.",
};

export const honestErrorCopy = (code: string | undefined): string | null =>
  code
    ? Object.hasOwn(COPY, code)
      ? COPY[code]!
      : "No pudimos guardarlo. Intente de nuevo."
    : null;

/** The code of a refusal: `honest_x` or `honest_x: detail`, else Postgres's own. */
export function honestErrorCode(error: unknown): string {
  const own = error instanceof Error ? /^([a-z_]+)(?::|$)/.exec(error.message)?.[1] : undefined;
  return own ?? errorCode(error);
}
