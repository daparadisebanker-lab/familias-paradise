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
    expect(w.body).toContain("Ya está lista la ventana de la semana de Valentina.");
    expect(w.body).not.toContain("http");
    expect(w.button).toEqual({ text: "Abrir la ventana", url: URL_ });
    expect(w.params).toEqual(["Rosa", "Valentina", "viernes 4 de junio"]);
    const p = renderWhatsApp("ventana_lista", {
      ...one,
      firstNames: "Mateo, Thiago y Valentina",
      count: "3",
    });
    expect(p.templateName).toBe("ventanas_semana");
    expect(p.button?.text).toBe("Abrir las ventanas");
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
    expect(e.subject).toBe("La ventana de la semana de Valentina");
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
