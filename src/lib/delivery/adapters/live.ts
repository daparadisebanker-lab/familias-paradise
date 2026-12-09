import type { Messenger } from "@/lib/ports/messenger";

import { MessengerError } from "../errors";
import { sendEmail, type EmailConfig } from "./email";
import { sendWhatsApp, type WhatsAppConfig } from "./whatsapp";

/**
 * The real Messenger (MESSENGER=live): WhatsApp Cloud API for "whatsapp", an e-mail HTTP
 * API for "email". Either channel may be left unconfigured; sending on it then fails as not
 * retryable, so the job falls back or reports it. Off by default (MESSENGER=fixture).
 *
 * Unlike the fixture it writes nothing to `outbox` (that table would hold sign-in codes in
 * clear). Idempotency for the weekly send lives in `delivery_messages`.
 */
export function createLiveMessenger(config: {
  whatsapp: WhatsAppConfig | null;
  email: EmailConfig | null;
}): Messenger {
  return {
    name: "live",
    async send(input) {
      if (input.channel === "whatsapp") {
        if (!config.whatsapp) throw new MessengerError("whatsapp_not_configured", false);
        return sendWhatsApp(input, config.whatsapp);
      }
      if (!config.email) throw new MessengerError("email_not_configured", false);
      return sendEmail(input, config.email);
    },
  };
}
