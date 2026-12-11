import type { Channel } from "@/lib/domain/enums";
import type { Tx } from "@/lib/db";

/**
 * Messenger port: WhatsApp utility templates and e-mail (spec §7, D-03). A message never
 * carries content about the child beyond the first name: the content lives behind a link.
 */
export const CHAT_TEMPLATES = {
  /** Sign-in code. variables: { code, minutes } */
  codigo_acceso: ["code", "minutes"],
  /**
   * Friday window link (siblings in one message). variables: { guardianName, firstNames,
   * count ("1" or more: singular or plural template), url, expiresOn }. Wording and the
   * Meta template: src/lib/delivery/messages.ts, docs/DELIVERY.md.
   */
  ventana_lista: ["guardianName", "firstNames", "count", "url", "expiresOn"],
  /** A new personal link (expired or used link re-sent). variables: { guardianName, url, expiresOn } */
  enlace_acceso: ["guardianName", "url", "expiresOn"],
} as const;

/**
 * Notices to staff. E-mail only: no WhatsApp template is submitted to Meta for them, and the
 * Messenger refuses them on WhatsApp. They carry counts and a link, never a student's name
 * or any content about a child.
 */
export const STAFF_EMAIL_TEMPLATES = {
  /** Thursday capture reminder to a tutor (E2-08). variables: { section, count, url } */
  recordatorio_captura: ["section", "count", "url"],
  /** To a tutor: family replies close to the 24 h promise (E7-04). variables: { count, url } */
  respuesta_pendiente: ["count", "url"],
  /** Monday summary to leadership (E12-04), aggregates only, as «n de N» (never a percentage). variables: { week, coverage, opened, replied, equity, url } */
  informe_direccion: ["week", "coverage", "opened", "replied", "equity", "url"],
  /** To the tutor: a capture went to the hard-week path (E3); no content. variables: { url } */
  aviso_semana_dificil: ["url"],
} as const;

/** Every template and the variables it takes. */
export const TEMPLATES = { ...CHAT_TEMPLATES, ...STAFF_EMAIL_TEMPLATES } as const;
export type TemplateName = keyof typeof TEMPLATES;
/** Templates that may go out on WhatsApp (each has a Meta template in docs/DELIVERY.md). */
export type WhatsAppTemplateName = keyof typeof CHAT_TEMPLATES;
/** The variable names a template takes. */
export type TemplateVariable<K extends TemplateName> = (typeof TEMPLATES)[K][number];

export function isWhatsAppTemplate(template: TemplateName): template is WhatsAppTemplateName {
  return Object.hasOwn(CHAT_TEMPLATES, template);
}

/** Staff notices are e-mail only; the other templates go on either channel. */
export function templateAllowsChannel(template: TemplateName, channel: Channel): boolean {
  return channel === "email" || isWhatsAppTemplate(template);
}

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
      if (!templateAllowsChannel(input.template, input.channel))
        throw new Error(`template_channel_not_allowed: ${input.template} on ${input.channel}`);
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
