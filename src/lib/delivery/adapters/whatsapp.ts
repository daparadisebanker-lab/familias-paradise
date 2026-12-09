import { templateAllowsChannel, type SendInput, type SendResult } from "@/lib/ports/messenger";

import { MessengerError, networkError } from "../errors";
import { linkSuffix, renderWhatsApp, whatsappTemplateFor } from "../messages";

/**
 * WhatsApp Business Platform, Cloud API (E5-02). Plain fetch, no SDK.
 *
 * UNVERIFIED: written from the Cloud API's documented shapes as known at the time of
 * writing; the official docs could not be reached from the build environment and no
 * credentials exist yet. It is covered by contract tests against mocked HTTP only and has
 * never been run against Meta. Before going live: confirm the Graph API version, the
 * request and error shapes, and the template names and language code (docs/DELIVERY.md).
 *
 *   POST https://graph.facebook.com/{version}/{phone-number-id}/messages
 *   Authorization: Bearer {access token}
 *   { messaging_product: "whatsapp", to, type: "template",
 *     template: { name, language: { code }, components: [...] },
 *     biz_opaque_callback_data }                       → { messages: [{ id: "wamid…" }] }
 */
export interface WhatsAppConfig {
  phoneNumberId: string;
  accessToken: string;
  apiVersion: string;
  languageCode: string;
  fetch?: typeof fetch;
  /** Request timeout in milliseconds. */
  timeoutMs?: number;
}

export function buildWhatsAppRequest(input: SendInput, config: WhatsAppConfig) {
  if (input.channel !== "whatsapp") throw new MessengerError("wrong_channel", false);
  if (!templateAllowsChannel(input.template, "whatsapp"))
    throw new MessengerError("template_channel_not_allowed", false);
  const spec = whatsappTemplateFor(input.template, input.variables);
  const rendered = renderWhatsApp(input.template, input.variables);
  const components: unknown[] = [
    { type: "body", parameters: rendered.params.map((text) => ({ type: "text", text })) },
  ];
  if (spec.category === "AUTHENTICATION") {
    // Authentication templates repeat the code in the copy-code button.
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: input.variables.code ?? "" }],
    });
  } else if ("button" in spec && spec.button) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: linkSuffix(input.variables.url ?? "") }],
    });
  }
  return {
    url: `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(config.phoneNumberId)}/messages`,
    init: {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: input.to.replace(/^\+/, ""),
        type: "template",
        template: {
          name: spec.name,
          language: { code: config.languageCode },
          components,
        },
        // Echoed in status webhooks: lets a receipt find a message whose id we never saved.
        biz_opaque_callback_data: input.idempotencyKey.slice(0, 512),
      }),
    } satisfies RequestInit,
  };
}

/**
 * Error codes worth another try on WhatsApp: throttling and temporary platform errors.
 * Everything else (recipient not on WhatsApp, template or parameter errors, bad token)
 * moves straight to the e-mail fallback.
 */
export const RETRYABLE_CODES = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131048, 131056]);

export function classifyWhatsAppError(status: number, body: unknown): MessengerError {
  const e = (body as { error?: { code?: unknown } } | null)?.error;
  const code = typeof e?.code === "number" ? e.code : null;
  if (status === 429 || status >= 500) return new MessengerError(`whatsapp_http_${status}`, true);
  if (code !== null) return new MessengerError(`whatsapp_${code}`, RETRYABLE_CODES.has(code));
  return new MessengerError(`whatsapp_http_${status}`, false);
}

export async function sendWhatsApp(input: SendInput, config: WhatsAppConfig): Promise<SendResult> {
  const { url, init } = buildWhatsAppRequest(input, config);
  const doFetch = config.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(url, {
      ...init,
      signal: AbortSignal.timeout(config.timeoutMs ?? 10_000),
    });
  } catch (error) {
    throw networkError("whatsapp", error);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw classifyWhatsAppError(response.status, body);
  const id = (body as { messages?: { id?: unknown }[] } | null)?.messages?.[0]?.id;
  if (typeof id !== "string" || id.length === 0) {
    // Accepted over HTTP but without an id: it may go out. Never retry it.
    throw new MessengerError("whatsapp_no_message_id", false, true);
  }
  return { providerId: id, status: "accepted" };
}
