import type { Channel } from "@/lib/domain/enums";
import type { Tx } from "@/lib/db";

/**
 * Messenger port: WhatsApp utility templates and e-mail (spec §7, D-03). A message never
 * carries content about the child beyond the first name: the content lives behind a link.
 */
export const TEMPLATES = {
  /** Sign-in code. variables: { code, minutes } */
  codigo_acceso: ["code", "minutes"],
  /** Friday window link. variables: { firstNames, url } (siblings in one message). */
  ventana_lista: ["firstNames", "url"],
  /** New sign-in link. variables: { url } */
  enlace_acceso: ["url"],
  /** Monday summary to leadership (E12-04), aggregates only. variables: { week, coverage, opened, replied, equity, url } */
  informe_direccion: ["week", "coverage", "opened", "replied", "equity", "url"],
} as const;
export type TemplateName = keyof typeof TEMPLATES;

export interface SendInput {
  channel: Channel;
  /** E.164 phone for WhatsApp, address for e-mail. */
  to: string;
  template: TemplateName;
  variables: Record<string, string>;
  /** Same key → sent at most once (retries are safe). */
  idempotencyKey: string;
}

export interface SendResult {
  providerId: string;
  /** "accepted": handed to the provider; delivery receipts arrive later. */
  status: "accepted" | "duplicate";
}

export interface Messenger {
  readonly name: string;
  send(input: SendInput, tx: Tx): Promise<SendResult>;
}

/**
 * Fixture: writes the message to the `outbox` table (readable at /dev/outbox) inside the
 * caller's system transaction. Nothing leaves the machine.
 */
export function createFixtureMessenger(): Messenger {
  return {
    name: "fixture",
    async send(input, tx) {
      const missing = TEMPLATES[input.template].filter((k) => !(k in input.variables));
      if (missing.length > 0) throw new Error(`template_variables_missing: ${missing.join(", ")}`);
      const rows = await tx.query<{ id: string }>(
        `insert into public.outbox (channel, to_address, template, payload, idempotency_key, adapter)
         values ($1, $2, $3, $4::jsonb, $5, 'fixture')
         on conflict (idempotency_key) do nothing
         returning id`,
        [
          input.channel,
          input.to,
          input.template,
          JSON.stringify(input.variables),
          input.idempotencyKey,
        ],
      );
      if (rows[0]) return { providerId: `fixture:${rows[0].id}`, status: "accepted" };
      const existing = await tx.one<{ id: string }>(
        "select id from public.outbox where idempotency_key = $1",
        [input.idempotencyKey],
      );
      return { providerId: `fixture:${existing.id}`, status: "duplicate" };
    },
  };
}
