import {
  isWhatsAppTemplate,
  type TemplateName,
  type TemplateVariable,
  type WhatsAppTemplateName,
} from "@/lib/ports/messenger";
import { emailInterfaceStack } from "@/app/typeface";

/**
 * What a family receives (E5-05): the WhatsApp template text and the e-mail (HTML and plain
 * text) for each Messenger template. The real adapters and /dev/outbox both render through
 * here, so the demo shows exactly what would be sent.
 *
 * Rule: no content about the child beyond the first name. The content lives behind the
 * personal link. Staff notices carry counts and a link only. Voice: usted, no exclamation
 * marks, no emoji (DESIGN_GUIDE §6).
 *
 * Every template in the Messenger port has an e-mail rendering (EMAILS) and every
 * WhatsApp-capable template has a Meta template (WHATSAPP_FOR): both are mapped types over
 * the port's template names, so adding a template without its rendering does not compile.
 * tests/delivery/messages.test.ts renders every template on every channel it allows.
 */

export const SCHOOL_LINE = "Paradise International College · Tacna";

/** "Valentina", "Valentina y Mateo", "Valentina, Mateo y Thiago". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

/** The token at the end of a personal link (the WhatsApp URL button's dynamic suffix). */
export function linkSuffix(url: string): string {
  const m = /\/e\/([A-Za-z0-9_-]{43})$/.exec(url);
  if (!m) throw new Error("link_malformed: expected …/e/<token>");
  return m[1]!;
}

// ── WhatsApp templates as submitted to Meta (docs/DELIVERY.md) ───────────────────────────
export interface WhatsAppTemplateSpec {
  /** Template name in WhatsApp Manager. */
  name: string;
  category: "UTILITY" | "AUTHENTICATION";
  /** Body with Meta's {{n}} placeholders, in order of `bodyVars`. */
  body: string;
  bodyVars: readonly string[];
  footer?: string;
  /** URL button with a dynamic suffix: https://<host>/e/{{1}}. */
  button?: { text: string; urlPrefix: "/e/" };
}

export const WHATSAPP_TEMPLATES = {
  ventana_semana: {
    name: "ventana_semana",
    category: "UTILITY",
    body:
      "Hola, {{1}}. Ya está lista la ventana de la semana de {{2}}. Ábrala con el botón de abajo. " +
      "El enlace es personal: no lo reenvíe. Vence el {{3}}. " +
      "Este chat no recibe respuestas; puede responder desde la ventana.",
    bodyVars: ["guardianName", "firstNames", "expiresOn"],
    footer: SCHOOL_LINE,
    button: { text: "Abrir la ventana", urlPrefix: "/e/" },
  },
  ventanas_semana: {
    name: "ventanas_semana",
    category: "UTILITY",
    body:
      "Hola, {{1}}. Ya están listas las ventanas de la semana de {{2}}, una para cada uno. " +
      "Ábralas con el botón de abajo. El enlace es personal: no lo reenvíe. Vence el {{3}}. " +
      "Este chat no recibe respuestas; puede responder desde cada ventana.",
    bodyVars: ["guardianName", "firstNames", "expiresOn"],
    footer: SCHOOL_LINE,
    button: { text: "Abrir las ventanas", urlPrefix: "/e/" },
  },
  enlace_nuevo: {
    name: "enlace_nuevo",
    category: "UTILITY",
    body:
      "Hola, {{1}}. Aquí tiene un enlace nuevo para entrar a Familias Paradise. " +
      "Es personal: no lo reenvíe. Vence el {{2}}. Si usted no lo pidió, puede ignorar este mensaje.",
    bodyVars: ["guardianName", "expiresOn"],
    footer: SCHOOL_LINE,
    button: { text: "Entrar", urlPrefix: "/e/" },
  },
  // Authentication templates use Meta's fixed text (in "tú"; it cannot be edited) and a
  // copy-code button. Shown here as Meta renders it in Spanish; confirm in WhatsApp Manager.
  codigo_acceso: {
    name: "codigo_acceso",
    category: "AUTHENTICATION",
    body: "*{{1}}* es tu código de verificación. Por tu seguridad, no lo compartas. Este código caduca en {{2}} minutos.",
    bodyVars: ["code", "minutes"],
  },
} as const satisfies Record<string, WhatsAppTemplateSpec>;

export type WhatsAppTemplateKey = keyof typeof WHATSAPP_TEMPLATES;

const WHATSAPP_FOR: {
  [K in WhatsAppTemplateName]: (variables: Record<string, string>) => WhatsAppTemplateSpec;
} = {
  ventana_lista: (v) =>
    Number(v.count ?? "1") > 1
      ? WHATSAPP_TEMPLATES.ventanas_semana
      : WHATSAPP_TEMPLATES.ventana_semana,
  enlace_acceso: () => WHATSAPP_TEMPLATES.enlace_nuevo,
  codigo_acceso: () => WHATSAPP_TEMPLATES.codigo_acceso,
};

/** The Meta template for a message. Staff notices have none: they are e-mail only. */
export function whatsappTemplateFor(
  template: TemplateName,
  variables: Record<string, string>,
): WhatsAppTemplateSpec {
  if (!isWhatsAppTemplate(template)) {
    throw new Error(`template_channel_not_allowed: ${template} is e-mail only`);
  }
  return WHATSAPP_FOR[template](variables);
}

/** WhatsApp parameters may not hold new lines, tabs or more than four spaces in a row. */
export function cleanParam(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {4,}/g, "   ")
    .trim();
}

export interface RenderedWhatsApp {
  templateName: string;
  body: string;
  footer?: string;
  button?: { text: string; url: string };
  /** Body parameters in Meta's order. */
  params: string[];
}

export function renderWhatsApp(
  template: TemplateName,
  variables: Record<string, string>,
): RenderedWhatsApp {
  const spec = whatsappTemplateFor(template, variables);
  const params = spec.bodyVars.map((k) => {
    const v = variables[k];
    if (v === undefined) throw new Error(`template_variables_missing: ${k}`);
    return cleanParam(v);
  });
  const body = spec.body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params[Number(n) - 1] ?? "");
  const url = variables.url;
  return {
    templateName: spec.name,
    body,
    footer: "footer" in spec ? spec.footer : undefined,
    button: "button" in spec && spec.button && url ? { text: spec.button.text, url } : undefined,
    params,
  };
}

// ── E-mail ────────────────────────────────────────────────────────────────────────────
export interface RenderedEmail {
  subject: string;
  /** Inbox preview line (hidden in the body). */
  preheader: string;
  html: string;
  text: string;
}

const C = {
  ground: "#F1ECE0",
  paper: "#FAF7EF",
  night: "#28282B",
  muted: "#5A5D61",
  line: "#D8D3C5",
  onNightMuted: "#DAD6CB",
};
const VOICE = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const UI = emailInterfaceStack;
const MONO = "'DM Mono', 'Courier New', Courier, monospace";

export function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeUrl(url: string): string {
  const u = new URL(url);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("link_malformed");
  return u.toString();
}

interface EmailParts {
  subject: string;
  preheader: string;
  eyebrow: string;
  greeting: string;
  headline: string;
  lines: string[];
  /** The one action. */
  action?: { label: string; url: string };
  /** Large, selectable value (the sign-in code). */
  code?: string;
  notes: string[];
}

/**
 * Letter-like e-mail: cream ground, the headline in the serif voice, one night button, the
 * record in mono. Tables and inline styles for e-mail clients; no images (it reads the same
 * with images off); a dark-mode block for clients that honour prefers-color-scheme.
 */
function layout(p: EmailParts): RenderedEmail {
  const e = escapeHtml;
  const button = p.action
    ? `<tr><td style="padding:32px 0 0 0;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="fpm-btn" bgcolor="${C.night}" style="border-radius:2px;background:${C.night};">
<a class="fpm-btn-a" href="${e(p.action.url)}" style="display:inline-block;padding:20px 32px;font:600 16px/16px ${UI};color:${C.ground};text-decoration:none;border-radius:2px;">${e(p.action.label)}</a>
</td></tr></table>
</td></tr>
<tr><td class="fpm-muted" style="padding:16px 0 0 0;font:400 14px/21px ${UI};color:${C.muted};">Si el botón no funciona, copie esta dirección en su navegador:<br><a class="fpm-ink" href="${e(p.action.url)}" style="color:${C.night};word-break:break-all;">${e(p.action.url)}</a></td></tr>`
    : "";
  const code = p.code
    ? `<tr><td style="padding:32px 0 0 0;"><div class="fpm-paper" style="background:${C.paper};padding:24px;font:600 38px/44px ${UI};letter-spacing:0.2em;color:${C.night};">${e(p.code)}</div></td></tr>`
    : "";
  const lines = p.lines
    .map(
      (l) =>
        `<tr><td class="fpm-ink" style="padding:16px 0 0 0;font:400 16px/24px ${UI};color:${C.night};">${e(l)}</td></tr>`,
    )
    .join("\n");
  const notes = p.notes
    .map(
      (n) =>
        `<tr><td class="fpm-muted" style="padding:8px 0 0 0;font:400 14px/21px ${UI};color:${C.muted};">${e(n)}</td></tr>`,
    )
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="es-PE">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${e(p.subject)}</title>
<style>
@media (prefers-color-scheme: dark) {
  .fpm-ground { background:${C.night} !important; }
  .fpm-ink { color:${C.ground} !important; }
  .fpm-muted { color:${C.onNightMuted} !important; }
  .fpm-paper { background:#3A3A3E !important; color:${C.ground} !important; }
  .fpm-btn { background:${C.ground} !important; }
  .fpm-btn-a { color:${C.night} !important; }
  .fpm-rule { border-color:#5A5D61 !important; }
}
</style>
</head>
<body class="fpm-ground" style="margin:0;padding:0;background:${C.ground};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(p.preheader)}</div>
<table role="presentation" class="fpm-ground" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ground}" style="background:${C.ground};">
<tr><td align="center" style="padding:32px 24px 48px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td class="fpm-ink" style="padding:0 0 48px 0;font:600 16px/24px ${UI};color:${C.night};">Paradise</td></tr>
<tr><td class="fpm-muted" style="font:500 11px/16px ${MONO};letter-spacing:0.1em;text-transform:uppercase;color:${C.muted};">&#8212;&nbsp;${e(p.eyebrow)}</td></tr>
<tr><td class="fpm-ink" style="padding:16px 0 0 0;font:400 16px/24px ${UI};color:${C.night};">${e(p.greeting)}</td></tr>
<tr><td class="fpm-ink" style="padding:8px 0 0 0;font:600 30px/35px ${VOICE};letter-spacing:-0.01em;color:${C.night};">${e(p.headline)}</td></tr>
${lines}
${code}
${button}
<tr><td style="padding:48px 0 0 0;"><div class="fpm-rule" style="border-top:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</div></td></tr>
${notes}
<tr><td class="fpm-muted" style="padding:16px 0 0 0;font:400 11px/16px ${MONO};letter-spacing:0.06em;text-transform:uppercase;color:${C.muted};">${e(SCHOOL_LINE)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    "Paradise",
    "",
    p.eyebrow.toUpperCase(),
    "",
    p.greeting,
    p.headline,
    "",
    ...p.lines.flatMap((l) => [l, ""]),
    ...(p.code ? [`Código: ${p.code}`, ""] : []),
    ...(p.action ? [`${p.action.label}: ${p.action.url}`, ""] : []),
    "—",
    ...p.notes,
    "",
    SCHOOL_LINE,
    "",
  ].join("\n");

  return { subject: p.subject, preheader: p.preheader, html, text };
}

const NOTE_PERSONAL = "No reenvíe este correo: el enlace abre su cuenta de Familias Paradise.";
const NOTE_WHY =
  "Recibe este correo porque la escuela tiene registrada esta dirección. Si no lo esperaba, avise a la oficina de la escuela.";

const NOTE_STAFF =
  "Recibe este aviso por su trabajo en Familias Paradise. No incluye nombres ni contenido sobre estudiantes.";

/** "1 estudiante", "3 estudiantes". */
function count(n: string, one: string, many: string): string {
  return `${n} ${n === "1" ? one : many}`;
}

type Get<K extends TemplateName> = (key: TemplateVariable<K>) => string;

const EMAILS: { [K in TemplateName]: (v: Get<K>) => EmailParts } = {
  ventana_lista: (v) => {
    const plural = Number(v("count")) > 1;
    const names = v("firstNames");
    return {
      subject: plural
        ? `Las ventanas de la semana de ${names}`
        : `La ventana de la semana de ${names}`,
      // The inbox preview leads with the child; the expiry is in the body.
      preheader: plural
        ? `Las ventanas de esta semana de ${names} ya están listas.`
        : `La ventana de esta semana de ${names} ya está lista.`,
      eyebrow: "Ventana de la semana",
      greeting: `Hola, ${v("guardianName")}.`,
      headline: plural
        ? `Ya están listas las ventanas de la semana de ${names}.`
        : `Ya está lista la ventana de la semana de ${names}.`,
      lines: [
        plural
          ? "Hay una para cada uno. Ábralas con su enlace personal."
          : "Ábrala con su enlace personal.",
        `El enlace es solo para usted y vence el ${v("expiresOn")}. Puede responder desde la ventana.`,
      ],
      action: { label: plural ? "Abrir las ventanas" : "Abrir la ventana", url: safeUrl(v("url")) },
      notes: [NOTE_PERSONAL, NOTE_WHY],
    };
  },
  enlace_acceso: (v) => ({
    subject: "Su enlace nuevo para Familias Paradise",
    preheader: `Vence el ${v("expiresOn")}.`,
    eyebrow: "Enlace nuevo",
    greeting: `Hola, ${v("guardianName")}.`,
    headline: "Aquí tiene un enlace nuevo para entrar.",
    lines: [
      `Es solo para usted y vence el ${v("expiresOn")}.`,
      "Si usted no lo pidió, puede ignorar este correo.",
    ],
    action: { label: "Entrar", url: safeUrl(v("url")) },
    notes: [NOTE_PERSONAL, NOTE_WHY],
  }),
  codigo_acceso: (v) => ({
    subject: "Su código para entrar a Familias Paradise",
    preheader: `Vence en ${v("minutes")} minutos.`,
    eyebrow: "Código para entrar",
    greeting: "Hola.",
    headline: "Este es su código para entrar.",
    lines: [`Escríbalo en la pantalla donde lo pidió. Vence en ${v("minutes")} minutos.`],
    code: v("code"),
    notes: [
      "Nadie de la escuela le pedirá este código. Si usted no lo pidió, ignore este correo.",
      NOTE_WHY,
    ],
  }),
  // ── Staff notices (e-mail only) ──
  recordatorio_captura: (v) => {
    const n = v("count");
    const missing =
      n === "1"
        ? "1 estudiante aún no tiene un momento esta semana"
        : `${n} estudiantes aún no tienen un momento esta semana`;
    return {
      subject: `${v("section")}: ${count(n, "estudiante", "estudiantes")} sin momento esta semana`,
      preheader: "La captura cierra el viernes a las 3:00 p. m.",
      eyebrow: `Captura · ${v("section")}`,
      greeting: "Hola.",
      headline: `En ${v("section")}, ${missing}.`,
      lines: [
        "La captura cierra el viernes a las 3:00 p. m.",
        "Sin un momento, ese estudiante no recibe ventana esta semana: no enviamos ventanas de relleno.",
      ],
      action: { label: "Grabar un momento", url: safeUrl(v("url")) },
      notes: [NOTE_STAFF],
    };
  },
  respuesta_pendiente: (v) => {
    const n = v("count");
    const one = n === "1";
    return {
      subject: one ? "Una respuesta de familia por leer" : `${n} respuestas de familias por leer`,
      preheader: "Las familias esperan que su respuesta se lea en 24 horas.",
      eyebrow: "Respuestas de familias",
      greeting: "Hola.",
      headline: one
        ? "Tiene 1 respuesta de una familia por leer."
        : `Tiene ${n} respuestas de familias por leer.`,
      lines: [
        "La escuela se compromete con las familias a leer cada respuesta en 24 horas.",
        "El contenido está en Familias Paradise, no en este correo.",
      ],
      action: { label: one ? "Leer la respuesta" : "Leer las respuestas", url: safeUrl(v("url")) },
      notes: [NOTE_STAFF],
    };
  },
  informe_direccion: (v) => ({
    subject: `Resumen semanal · ${v("week")}`,
    preheader: `Estudiantes que recibieron su ventana: ${v("coverage")}.`,
    eyebrow: `Resumen semanal · ${v("week")}`,
    greeting: "Hola.",
    headline: "Así llegó la ventana de la semana a las familias.",
    lines: [
      `Estudiantes que recibieron su ventana el viernes: ${v("coverage")}.`,
      `Ventanas entregadas que la familia abrió antes del lunes: ${v("opened")}.`,
      `Ventanas entregadas con respuesta de la familia, hasta hoy: ${v("replied")}.`,
      `Estudiantes con dos semanas seguidas o más sin ventana: ${v("equity")}.`,
    ],
    action: { label: "Abrir el tablero", url: safeUrl(v("url")) },
    notes: ["Solo conteos: sin nombres ni contenido de ventanas o respuestas.", NOTE_STAFF],
  }),
  aviso_semana_dificil: (v) => ({
    subject: "Una ventana de esta semana necesita sus palabras",
    preheader: "No preparamos borradores cuando una captura toca un tema delicado.",
    eyebrow: "Semana difícil",
    greeting: "Hola.",
    headline: "Una ventana de esta semana necesita sus palabras.",
    lines: [
      "Una captura toca un tema delicado. En ese caso no preparamos un borrador: la ventana la escribe usted, palabra por palabra, y termina en una conversación con la familia.",
      "La encontrará en la revisión del viernes, marcada como semana difícil.",
    ],
    action: { label: "Abrir la revisión", url: safeUrl(v("url")) },
    notes: [NOTE_STAFF],
  }),
};

export function renderEmail(
  template: TemplateName,
  variables: Record<string, string>,
): RenderedEmail {
  const get = (k: string): string => {
    const value = variables[k];
    if (value === undefined) throw new Error(`template_variables_missing: ${k}`);
    return value;
  };
  const render = EMAILS[template] as (v: Get<TemplateName>) => EmailParts;
  return layout(render(get));
}
