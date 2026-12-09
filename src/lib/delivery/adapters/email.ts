import type { SendInput, SendResult } from "@/lib/ports/messenger";

import { MessengerError, networkError } from "../errors";
import { renderEmail, type RenderedEmail } from "../messages";

/**
 * E-mail through a transactional provider's HTTP API (E5-03). Plain fetch, no SDK. The
 * provider-specific part is one mapping (request and response); adding another provider
 * means another entry in EMAIL_PROVIDERS, nothing else.
 *
 * UNVERIFIED: the "resend" mapping follows the provider's documented API as known at the
 * time of writing (POST /emails, Bearer key, Idempotency-Key header, `{ id }` back). The
 * docs could not be reached from the build environment and no key exists yet: it is covered
 * by contract tests against mocked HTTP only and has never sent a real e-mail. The provider
 * itself is an open choice (D-09, legal review of processors, L-03).
 */
export interface EmailMessage extends RenderedEmail {
  from: string;
  to: string;
  replyTo?: string;
  idempotencyKey: string;
}

export interface EmailProviderMapping {
  request(message: EmailMessage, apiKey: string): { url: string; init: RequestInit };
  /** Provider message id from a successful response body. */
  messageId(body: unknown): string | null;
}

export const EMAIL_PROVIDERS = {
  resend: {
    request: (m, apiKey) => ({
      url: "https://api.resend.com/emails",
      init: {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "idempotency-key": m.idempotencyKey.slice(0, 256),
        },
        body: JSON.stringify({
          from: m.from,
          to: [m.to],
          subject: m.subject,
          html: m.html,
          text: m.text,
          ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        }),
      },
    }),
    messageId: (body) => {
      const id = (body as { id?: unknown } | null)?.id;
      return typeof id === "string" && id ? id : null;
    },
  },
} as const satisfies Record<string, EmailProviderMapping>;

export type EmailProvider = keyof typeof EMAIL_PROVIDERS;

export interface EmailConfig {
  provider: EmailProvider;
  apiKey: string;
  from: string;
  replyTo?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function buildEmailRequest(input: SendInput, config: EmailConfig) {
  if (input.channel !== "email") throw new MessengerError("wrong_channel", false);
  const rendered = renderEmail(input.template, input.variables);
  return EMAIL_PROVIDERS[config.provider].request(
    {
      ...rendered,
      from: config.from,
      to: input.to,
      replyTo: config.replyTo,
      idempotencyKey: input.idempotencyKey,
    },
    config.apiKey,
  );
}

export async function sendEmail(input: SendInput, config: EmailConfig): Promise<SendResult> {
  const { url, init } = buildEmailRequest(input, config);
  const doFetch = config.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(url, {
      ...init,
      signal: AbortSignal.timeout(config.timeoutMs ?? 10_000),
    });
  } catch (error) {
    throw networkError("email", error);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    // 409 with an idempotency key: the same e-mail was already accepted.
    if (response.status === 409)
      return { providerId: `dup:${input.idempotencyKey}`, status: "duplicate" };
    throw new MessengerError(
      `email_http_${response.status}`,
      response.status === 429 || response.status >= 500,
    );
  }
  const id = EMAIL_PROVIDERS[config.provider].messageId(body);
  if (!id) throw new MessengerError("email_no_message_id", false, true);
  return { providerId: id, status: "accepted" };
}
