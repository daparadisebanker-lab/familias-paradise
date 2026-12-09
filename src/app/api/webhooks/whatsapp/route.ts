import {
  parseStatusNotifications,
  verifySubscription,
  verifyWebhookSignature,
} from "@/lib/delivery/adapters/whatsapp-webhook";
import { applyProviderStatus } from "@/lib/delivery/status";
import { env } from "@/lib/env";
import { errorCode, log } from "@/lib/log";

export const dynamic = "force-dynamic";

const MAX_BODY = 256 * 1024;

/**
 * WhatsApp delivery receipts (E5-02). Not configured (no app secret or verify token): 404,
 * as if the route did not exist. Every POST must carry a valid X-Hub-Signature-256.
 */
export async function GET(request: Request) {
  const token = env().WHATSAPP_VERIFY_TOKEN;
  if (!token) return new Response("Not Found", { status: 404 });
  const challenge = verifySubscription(new URL(request.url).searchParams, token);
  if (!challenge) return new Response("Forbidden", { status: 403 });
  return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
}

export async function POST(request: Request) {
  const secret = env().WHATSAPP_APP_SECRET;
  if (!secret) return new Response("Not Found", { status: 404 });
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY) return new Response("Payload Too Large", { status: 413 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response("Payload Too Large", { status: 413 });
  if (!verifyWebhookSignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
    log.warn("delivery.webhook.bad_signature", {});
    return new Response("Unauthorized", { status: 401 });
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }
  const statuses = parseStatusNotifications(json);
  let applied = 0;
  for (const s of statuses) {
    try {
      if ((await applyProviderStatus(s)) === "applied") applied += 1;
    } catch (error) {
      // Answer 500 so the provider retries; receipts are idempotent.
      log.error("delivery.webhook.failed", error, { errorCode: errorCode(error) });
      return new Response("Error", { status: 500 });
    }
  }
  log.info("delivery.webhook", { received: statuses.length, applied });
  return Response.json({ received: statuses.length, applied });
}
