import { z } from "zod";

import { asSystem, type Tx } from "@/lib/db";
import { log } from "@/lib/log";

import { failInTx } from "./job";

/**
 * Provider delivery receipts (WhatsApp status webhooks) mapped onto messages and the
 * per-window `deliveries` rows. Receipts can arrive late, twice or out of order: each one
 * only moves a message forward, never back.
 *
 *   sent       → deliveries 'enviado'   (an 'incierto' message becomes 'aceptado')
 *   delivered  → message and deliveries 'entregado'
 *   read       → treated as delivered; reading is not tracked (E5-06: first open only,
 *                recorded by the app when the window is opened)
 *   failed     → message 'fallido'; the next attempt or the e-mail fallback is planned
 */
export const providerStatusSchema = z.object({
  providerId: z.string().min(1).max(200),
  status: z.enum(["sent", "delivered", "read", "failed"]),
  at: z.date(),
  /** Our idempotency key, echoed by the provider (WhatsApp biz_opaque_callback_data). */
  reference: z.string().max(200).optional(),
  errorCode: z.string().max(80).optional(),
  /** Whether a failure is worth retrying on the same channel. */
  retryable: z.boolean().optional(),
});
export type ProviderStatus = z.infer<typeof providerStatusSchema>;

export type StatusOutcome = "applied" | "ignored" | "unknown_message";

export async function applyProviderStatus(input: ProviderStatus): Promise<StatusOutcome> {
  const s = providerStatusSchema.parse(input);
  return asSystem("delivery.status", async (tx) => {
    // By provider id; failing that, by our idempotency key echoed back by the provider
    // (a message whose id we never saved because its outcome was uncertain).
    const m = await tx.maybeOne<{ id: string; state: string; provider_id: string | null }>(
      `select id, state, provider_id from public.delivery_messages
        where provider_id = $1 or ($2::text is not null and idempotency_key = $2::text)
        order by (provider_id = $1) desc nulls last limit 1 for update`,
      [s.providerId, s.reference ?? null],
    );
    if (!m) return "unknown_message" as const;

    if (s.status === "failed") {
      if (!["aceptado", "incierto", "enviando"].includes(m.state)) return "ignored" as const;
      await failInTx(tx, m.id, s.errorCode ?? "provider_failed", s.retryable ?? false, s.at);
      return "applied" as const;
    }

    if (s.status === "sent") {
      if (m.state === "incierto") {
        await tx.query(
          `update public.delivery_messages set state = 'aceptado', provider_id = coalesce(provider_id, $2),
                  sent_at = coalesce(sent_at, $3) where id = $1`,
          [m.id, s.providerId, s.at],
        );
        await markReached(tx, m.id, "enviado", s.providerId, s.at);
        return "applied" as const;
      }
      return "ignored" as const;
    }

    // delivered / read
    if (!["aceptado", "incierto"].includes(m.state)) return "ignored" as const;
    await tx.query(
      `update public.delivery_messages set state = 'entregado', delivered_at = $2,
              provider_id = coalesce(provider_id, $3), sent_at = coalesce(sent_at, $2)
        where id = $1`,
      [m.id, s.at, s.providerId],
    );
    await markReached(tx, m.id, "entregado", s.providerId, s.at);
    return "applied" as const;
  }).then((outcome) => {
    log.info("delivery.status", { outcome, status: s.status });
    return outcome;
  });
}

async function markReached(
  tx: Tx,
  messageId: string,
  status: "enviado" | "entregado",
  providerId: string,
  at: Date,
) {
  await tx.query(
    `update public.deliveries set status = $2::public.delivery_status, provider_id = coalesce(provider_id, $3)
      where message_id = $1 and status in ('pendiente', 'enviado')
        and (error is null or error <> 'window_not_deliverable')`,
    [messageId, status, providerId],
  );
  // A window whose only message was uncertain is now known to have been delivered.
  await tx.query(
    `update public.windows w set status = 'entregado', delivered_at = coalesce(delivered_at, $2)
      where w.status in ('programado', 'fallido')
        and w.id in (select d.window_id from public.deliveries d
                      where d.message_id = $1 and d.status in ('enviado', 'entregado'))
        and app.window_has_valid_approval(w)`,
    [messageId, at],
  );
}
