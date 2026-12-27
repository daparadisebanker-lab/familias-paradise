# Honest by Paradise

Snacks and lunches ordered ahead: a family chooses, pays, the kitchen cooks what is paid, labels it and hands it over. Source: the owner's proposal «Honest by Paradise · Plataforma propia e integración» v1.0 (26 Dec 2026). The menu, the recipe process and weekly ordering follow the project's document N.º 04 «Carta de alimentos, recetas y planificación nutricional», received on 27 Dec 2026 up to its §7 (the rest has not arrived). This is its MVP (phase 3). Everything here is fictional data until the legal review is closed.

## 1. What is built

| Who | Where | What |
|---|---|---|
| Guardian | `/almuerzos/[studentId]` (from Inicio) | The next menus, their children's orders, what is still to pay (one payment for all the children), refunds owed |
| | `/almuerzos/[studentId]/[dia]` | Choose a signature dish or build a lunch, and pick a snack; see and cancel an order |
| | `/almuerzos/[studentId]/semana` | Order several days at once: a signature dish and a snack for each |
| | `/almuerzos/[studentId]/restricciones` | Declare allergens |
| | `/almuerzos/pago/[paymentId]` | The payment and its result |
| Kitchen (`kitchen`) | `/honest`, `/honest/etiquetas` | Orders by level, special orders, portions and ingredients to prepare, orders by section, orders held for an allergen, production steps; labels to print |
| Distribution (`distribution`) | `/honest/entrega` | Find an order (label code, number, name or section), record the hand-over or why not |
| Honest manager (`honest_manager`) | all of `/honest` | Also menus, dishes, recipes and their approval, signature dishes («platos de autor»), payments at Caja, refunds, substitutions |
| School office (`admin`) | `/admin/restricciones` | Confirm or refuse a restriction |

The school's people data is the master and stays in its own tables; Honest refers to student, guardian and section ids and copies nothing. A roster import, a section change or a withdrawal therefore reaches Honest at once: there is no synchronisation to run. Staff get the three roles in `/admin/secciones` or in the roster file (`honest`, `cocina`, `distribucion`).

## 2. How it works

- **One order is one meal** (`almuerzo` or `refrigerio`), because they are handed over at different times. A child has at most one live order per day and meal.
- **States:** `pendiente_pago → confirmado → en_produccion → preparado → listo → entregado` (or `no_entregado`, with a reason). A paid order with an allergen conflict stops at `pagado`. Cancelling a paid order goes to `reembolso_pendiente → reembolsado`. `ORDER_TRANSITIONS` (`src/lib/honest/rules.ts`) and `app.honest_next_statuses` are the same table, compared by a test.
- **Money** is whole céntimos. Prices are copied to the order; a published menu keeps its prices.
- **Payments.** `demo` (approve or reject on screen) exists only in demo mode. Otherwise `manual`: the family pays at Caja and the manager records the exact amount and the operation number. A gateway is a new provider: a migration that widens the check on `honest_payments.provider`, and a webhook that calls `app.honest_settle_payment` as the system. That function is idempotent and refuses a wrong amount or a reused reference.
- **Allergens** are marked on ingredients; a dish carries those of its recipe. A declaration protects **at once**, before the office confirms it. Asking to avoid fewer has no effect until the office confirms. The check runs when ordering, when paying, when production starts, at every kitchen step and on a substitution, against the recipe ordered *and* the current one.
- **Labels** carry the first name and an initial, the section, the number, the dishes and a code that opens the hand-over screen. No surname and no health data.
- **Recipes are versioned** and each version needs six sign-offs, in order, before it is offered: nutritionist's criteria, chef's recipe, cost and yield, tasting, nutritionist's check, management's approval (`RECIPE_STEPS`, `honest_recipe_steps`). Until the sixth, families and the kitchen keep the version in force (`app.honest_current_recipe`). A version that fails a step is written again. The manager records every step; the app does not verify who decided it.
- **Signature dishes** are whole lunches. A family sees one when it is marked as reviewed by the nutrition team and all its dishes are on that day's menu; ordering it creates an ordinary order.
- **A week** is one submission: every day is ordered or none is.

Code: `src/lib/honest`, `src/app/honest`, `src/app/(familia)/almuerzos`, migrations 1100–1103, seed `src/seed/honest.ts`. Access: SECURITY_MODEL §3 and §4. Tests: `tests/honest`, `tests/rls/honest.test.ts`, `tests/e2e/honest.e2e.mjs`.

## 3. Defaults that wait for the school (BACKLOG D-13 to D-18)

| Topic | Default in the code | Where it changes |
|---|---|---|
| Lunch | One base, one protein, one to three vegetables, up to two sides, at most one sauce and one drink; a snack is one item | `CHOICES` in `rules.ts` and `app.honest_check_lunch`, together |
| Dishes | Those of document N.º 04. Snacks and drinks are the first proposal's examples | `/honest/productos` |
| Quantities, costs, prices, signature dishes, allergens | Fictional examples (S/ 14.00 and S/ 6.00) | `/honest/productos`, `/honest/platos-de-autor`, `/honest/menus` |
| Daily offer | The document's table, shown as a guide when a menu is made (`DAILY_OFFER`); not enforced | `rules.ts` |
| Closing time | 5:00 p. m. of the school day before; changes and cancellations close at the same time | Each menu's form |
| Cancellation | Before the closing time, with the full amount owed back outside the app | `app.honest_cancel_order` |
| Name | «Honest by Paradise» only; «Honest School» and «Honest Restaurant» are not used | Interface text |

## 4. Not built (later phases of the proposal)

Inventory, purchases and suppliers; subscriptions, monthly plans and balances; roles for the nutritionist, the chef and management; reserve plates; delivery points; the restaurant and other sites; WhatsApp notices and reminders; reports for leadership; the real payment gateway and electronic receipts.
