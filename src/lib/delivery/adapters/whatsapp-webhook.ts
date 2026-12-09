import { createHmac, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import type { ProviderStatus } from "../status";
import { RETRYABLE_CODES } from "./whatsapp";

/**
 * WhatsApp webhooks (UNVERIFIED against Meta, see ./whatsapp.ts): the subscription
 * handshake (GET with hub.* parameters) and signed status notifications (POST with
 * X-Hub-Signature-256: sha256=<HMAC-SHA256 of the raw body with the app secret>).
 *
 * Only `statuses` are read. Incoming `messages` (a family writing back to the number) are
 * not stored or read: the template says the chat does not receive replies.
 */
export function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  appSecret: string,
): boolean {
  const given = /^sha256=([0-9a-f]{64})$/i.exec(header ?? "")?.[1];
  if (!given) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const actual = Buffer.from(given, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** GET handshake: returns the challenge to echo, or null to refuse. */
export function verifySubscription(params: URLSearchParams, verifyToken: string): string | null {
  const token = params.get("hub.verify_token") ?? "";
  const a = Buffer.from(token);
  const b = Buffer.from(verifyToken);
  const ok =
    params.get("hub.mode") === "subscribe" && a.length === b.length && timingSafeEqual(a, b);
  const challenge = params.get("hub.challenge");
  return ok && challenge && /^[\w-]{1,200}$/.test(challenge) ? challenge : null;
}

const statusSchema = z.object({
  id: z.string().min(1).max(200),
  status: z.string(),
  timestamp: z.string().regex(/^\d{1,12}$/),
  biz_opaque_callback_data: z.string().max(512).optional(),
  errors: z.array(z.object({ code: z.number().int() }).loose()).optional(),
});

const payloadSchema = z.object({
  object: z.string(),
  entry: z
    .array(
      z
        .object({
          changes: z
            .array(
              z
                .object({
                  value: z.object({ statuses: z.array(z.unknown()).optional() }).loose(),
                })
                .loose(),
            )
            .default([]),
        })
        .loose(),
    )
    .default([]),
});

const MAP: Record<string, ProviderStatus["status"]> = {
  sent: "sent",
  delivered: "delivered",
  read: "read",
  failed: "failed",
};

export function parseStatusNotifications(json: unknown): ProviderStatus[] {
  const payload = payloadSchema.safeParse(json);
  if (!payload.success || payload.data.object !== "whatsapp_business_account") return [];
  const out: ProviderStatus[] = [];
  for (const entry of payload.data.entry) {
    for (const change of entry.changes) {
      for (const raw of change.value.statuses ?? []) {
        const s = statusSchema.safeParse(raw);
        if (!s.success) continue;
        const status = MAP[s.data.status];
        if (!status) continue;
        const code = s.data.errors?.[0]?.code;
        out.push({
          providerId: s.data.id,
          status,
          at: new Date(Number(s.data.timestamp) * 1000),
          reference: s.data.biz_opaque_callback_data,
          errorCode: code !== undefined ? `whatsapp_${code}` : undefined,
          retryable: code !== undefined ? RETRYABLE_CODES.has(code) : undefined,
        });
      }
    }
  }
  return out;
}
