import { describe, expect, it } from "vitest";

import { chooseChannel, deliveryJobKey } from "@/lib/delivery/job";
import {
  joinNames,
  linkSuffix,
  renderEmail,
  renderWhatsApp,
  WHATSAPP_TEMPLATES,
} from "@/lib/delivery/messages";
import { backoffMinutes } from "@/lib/delivery/policy";
import { isQuiet, nextAllowed, quietHoursFor } from "@/lib/delivery/quiet-hours";
import { fixedClock } from "@/lib/ports/clock";
import {
  CHAT_TEMPLATES,
  createFixtureMessenger,
  isWhatsAppTemplate,
  STAFF_EMAIL_TEMPLATES,
  TEMPLATES,
  type TemplateName,
} from "@/lib/ports/messenger";
import { buildWhatsAppRequest } from "@/lib/delivery/adapters/whatsapp";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
const URL_ = `https://familias.example.com/e/${TOKEN}`;
const one = {
  guardianName: "Rosa",
  firstNames: "Valentina",
  count: "1",
  url: URL_,
  expiresOn: "viernes 4 de junio",
};

describe("message wording (E5-05)", () => {
  it("joins sibling names the Spanish way", () => {
    expect(joinNames(["Valentina"])).toBe("Valentina");
    expect(joinNames(["Mateo", "Valentina"])).toBe("Mateo y Valentina");
    expect(joinNames(["Mateo", "Thiago", "Valentina"])).toBe("Mateo, Thiago y Valentina");
  });

  it("WhatsApp: singular and plural templates, link only in the button", () => {
    const w = renderWhatsApp("ventana_lista", one);
    expect(w.templateName).toBe("ventana_semana");
    expect(w.body).toContain("Ya está listo el Momento de la semana de Valentina.");
    expect(w.body).not.toMatch(/\bventanas?\b/i);
    expect(w.body).not.toContain("http");
    expect(w.button).toEqual({ text: "Ver el Momento", url: URL_ });
    expect(w.params).toEqual(["Rosa", "Valentina", "viernes 4 de junio"]);
    const p = renderWhatsApp("ventana_lista", {
      ...one,
      firstNames: "Mateo, Thiago y Valentina",
      count: "3",
    });
    expect(p.templateName).toBe("ventanas_semana");
    expect(p.body).toContain(
      "Ya están listos los Momentos de la semana de Mateo, Thiago y Valentina",
    );
    expect(p.button?.text).toBe("Ver los Momentos");
  });

  it("follows the voice: no exclamation marks, no emoji, usted", () => {
    for (const spec of Object.values(WHATSAPP_TEMPLATES)) {
      if (spec.category === "AUTHENTICATION") continue; // Meta's fixed text
      expect(spec.body).not.toMatch(/[!¡]/);
      expect(spec.body).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(spec.body).not.toMatch(/\{\{\d+\}\}$/); // Meta refuses a trailing variable
      expect(spec.body).not.toMatch(/^\{\{/);
      expect("footer" in spec ? spec.footer.length : 0).toBeLessThanOrEqual(60);
      expect("button" in spec ? spec.button.text.length : 0).toBeLessThanOrEqual(25);
    }
    for (const t of ["ventana_lista", "enlace_acceso"] as const) {
      const e = renderEmail(t, one);
      expect(`${e.subject} ${e.text}`).not.toMatch(/[!¡]/);
    }
  });

  it("WhatsApp parameters cannot carry new lines or long runs of spaces", () => {
    const w = renderWhatsApp("ventana_lista", { ...one, guardianName: "Rosa\n\nMaría     T" });
    expect(w.params[0]).toBe("Rosa María   T");
  });

  it("e-mail: HTML and plain text with the same link, dark mode, no images, escaped", () => {
    const e = renderEmail("ventana_lista", { ...one, guardianName: "<b>Rosa</b>" });
    expect(e.subject).toBe("El Momento de la semana de Valentina");
    // The inbox preview leads with the child, not the expiry.
    expect(e.preheader).toBe("El Momento de esta semana de Valentina ya está listo.");
    expect(
      renderEmail("ventana_lista", { ...one, firstNames: "Mateo y Valentina", count: "2" })
        .preheader,
    ).toBe("Los Momentos de esta semana de Mateo y Valentina ya están listos.");
    expect(e.html).toContain(`href="${URL_}"`);
    expect(e.text).toContain(URL_);
    expect(e.html).toContain('name="color-scheme" content="light dark"');
    expect(e.html).toContain("prefers-color-scheme: dark");
    expect(e.html).not.toMatch(/<img/i);
    expect(e.html).not.toContain("<b>Rosa</b>");
    expect(e.html).toContain("&lt;b&gt;Rosa&lt;/b&gt;");
    expect(() => renderEmail("ventana_lista", { ...one, url: "javascript:alert(1)" })).toThrow();
  });

  it("the sign-in code e-mail carries the code and nothing about a child", () => {
    const e = renderEmail("codigo_acceso", { code: "482913", minutes: "10" });
    expect(e.html).toContain("482913");
    expect(e.text).toContain("Código: 482913");
    expect(e.subject).not.toContain("482913");
  });

  it("extracts the token for the WhatsApp URL button", () => {
    expect(linkSuffix(URL_)).toBe(TOKEN);
    expect(() => linkSuffix("https://familias.example.com/ventana/1")).toThrow(/link_malformed/);
  });
});

/** Sample values for every variable any template takes (fictional). */
const SAMPLE: Record<string, string> = {
  ...one,
  code: "482913",
  minutes: "10",
  section: "4.º B",
  week: "Sem 12 · 17–21 may",
  // The Monday e-mail for week 12 of the seed (revision 3), as tests/insights sends it.
  coverage: "150 de 168",
  opened: "99 de 150",
  replied: "6 de 150",
  equity: "1",
};
const only = (t: TemplateName) =>
  Object.fromEntries(TEMPLATES[t].map((k) => [k, SAMPLE[k]!])) as Record<string, string>;
const ALL = Object.keys(TEMPLATES) as TemplateName[];

describe("every template has a rendering on every channel it allows", () => {
  it("the template list is the union of chat and staff templates, with no overlap", () => {
    expect(ALL.sort()).toEqual(
      [...Object.keys(CHAT_TEMPLATES), ...Object.keys(STAFF_EMAIL_TEMPLATES)].sort(),
    );
  });

  it.each(ALL)("%s: e-mail renders from its own variables only, in the voice", (t) => {
    const e = renderEmail(t, only(t));
    const words = `${e.subject} ${e.preheader} ${e.text}`;
    expect(words).not.toMatch(/[!¡]/);
    expect(words).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(words).not.toMatch(/(^|[\s¿])(tú|tu|te|tus)[\s.,?]/i); // usted, never tú
    expect(e.text).not.toContain("undefined");
    expect(e.html).not.toMatch(/<img/i);
    // A missing variable is refused, never rendered as blank.
    for (const k of TEMPLATES[t]) {
      const rest = { ...only(t) };
      delete rest[k];
      expect(() => renderEmail(t, rest)).toThrow(/template_variables_missing/);
    }
  });

  it.each(ALL)("%s: WhatsApp only for chat templates; staff notices are e-mail only", (t) => {
    if (isWhatsAppTemplate(t)) {
      const w = renderWhatsApp(t, only(t));
      expect(w.body).not.toContain("{{");
      expect(w.body).not.toContain("undefined");
    } else {
      expect(() => renderWhatsApp(t, only(t))).toThrow(/template_channel_not_allowed/);
      expect(() =>
        buildWhatsAppRequest(
          {
            channel: "whatsapp",
            to: "+51900000000",
            template: t,
            variables: only(t),
            idempotencyKey: "k",
          },
          { phoneNumberId: "1", accessToken: "x", apiVersion: "v23.0", languageCode: "es" },
        ),
      ).toThrow(/template_channel_not_allowed/);
    }
  });

  it("the fixture Messenger refuses a staff notice on WhatsApp", async () => {
    const m = createFixtureMessenger();
    const tx = { query: async () => [], one: async () => ({}), maybeOne: async () => null };
    await expect(
      m.send(
        {
          channel: "whatsapp",
          to: "+51900000000",
          template: "aviso_semana_dificil",
          variables: { url: URL_ },
          idempotencyKey: "k",
        },
        tx as never,
      ),
    ).rejects.toThrow(/template_channel_not_allowed/);
  });

  it("staff notices carry counts and a link, never a child's name, and agree in number", () => {
    const one1 = renderEmail("recordatorio_captura", { section: "4.º B", count: "1", url: URL_ });
    expect(one1.text).toContain("1 estudiante aún no tiene");
    const many = renderEmail("respuesta_pendiente", { count: "3", url: URL_ });
    expect(many.subject).toBe("3 respuestas de familias por leer");
    for (const t of Object.keys(STAFF_EMAIL_TEMPLATES) as TemplateName[]) {
      expect(TEMPLATES[t]).not.toContain("firstNames");
      expect(TEMPLATES[t]).not.toContain("guardianName");
    }
  });
});

describe("quiet hours and backoff (E5-07)", () => {
  const def = quietHoursFor(null);
  it("defaults to 21:00–07:00 Lima, crossing midnight", () => {
    expect(isQuiet(new Date("2027-05-28T16:00:00-05:00"), def)).toBe(false);
    expect(isQuiet(new Date("2027-05-28T21:00:00-05:00"), def)).toBe(true);
    expect(isQuiet(new Date("2027-05-29T06:59:00-05:00"), def)).toBe(true);
    expect(nextAllowed(new Date("2027-05-28T23:10:00-05:00"), def).toISOString()).toBe(
      new Date("2027-05-29T07:00:00-05:00").toISOString(),
    );
    expect(nextAllowed(new Date("2027-05-29T02:00:00-05:00"), def).toISOString()).toBe(
      new Date("2027-05-29T07:00:00-05:00").toISOString(),
    );
  });
  it("uses the guardian's own hours when set", () => {
    const q = quietHoursFor({ quiet_start: "15:00:00", quiet_end: "18:00:00" });
    expect(nextAllowed(new Date("2027-05-28T16:00:00-05:00"), q).toISOString()).toBe(
      new Date("2027-05-28T18:00:00-05:00").toISOString(),
    );
  });
  it("backs off 5, 20, then 60 minutes", () => {
    expect([1, 2, 3, 4].map(backoffMinutes)).toEqual([5, 20, 60, 60]);
  });
  it("chooses WhatsApp, then e-mail, honouring an e-mail preference", () => {
    expect(chooseChannel({ whatsapp: true, email: true, preferred_channel: null })).toBe(
      "whatsapp",
    );
    expect(chooseChannel({ whatsapp: true, email: true, preferred_channel: "email" })).toBe(
      "email",
    );
    expect(chooseChannel({ whatsapp: false, email: true, preferred_channel: "whatsapp" })).toBe(
      "email",
    );
    expect(chooseChannel({ whatsapp: false, email: false, preferred_channel: null })).toBeNull();
  });
  it("keys each run by the Lima five-minute slot", () => {
    expect(deliveryJobKey(fixedClock("2027-05-28T16:04:59-05:00"))).toBe("2027-05-28T16:00");
    expect(deliveryJobKey(fixedClock("2027-05-28T16:05:00-05:00"))).toBe("2027-05-28T16:05");
  });
});
