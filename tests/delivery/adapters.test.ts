import { createHmac } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { sendEmail } from "@/lib/delivery/adapters/email";
import { createLiveMessenger } from "@/lib/delivery/adapters/live";
import { sendWhatsApp } from "@/lib/delivery/adapters/whatsapp";
import {
  parseStatusNotifications,
  verifySubscription,
  verifyWebhookSignature,
} from "@/lib/delivery/adapters/whatsapp-webhook";
import { MessengerError } from "@/lib/delivery/errors";
import { resetEnvCache } from "@/lib/env";
import type { SendInput } from "@/lib/ports/messenger";

/**
 * Contract tests for the real adapters, against mocked HTTP. They pin the request we send
 * and how we read answers and errors. They have NEVER been run against Meta or an e-mail
 * provider (no credentials; docs unreachable from the build environment): docs/DELIVERY.md.
 */
const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
const input: SendInput = {
  channel: "whatsapp",
  to: "+51900000101",
  template: "ventana_lista",
  variables: {
    guardianName: "Rosa",
    firstNames: "Valentina",
    count: "1",
    url: `https://familias.example.com/e/${TOKEN}`,
    expiresOn: "viernes 4 de junio",
  },
  idempotencyKey: "ventana:w:g:r1:whatsapp:1",
};
const wa = {
  phoneNumberId: "123456789012345",
  accessToken: "test-token-not-real-000000",
  apiVersion: "v23.0",
  languageCode: "es",
};

function mockFetch(status: number, body: unknown) {
  return vi.fn<(url: string | URL | Request, init?: RequestInit) => Promise<Response>>(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );
}

describe("WhatsApp Cloud API adapter (contract, mocked HTTP)", () => {
  it("sends the approved template with body parameters and the link token as the button suffix", async () => {
    const fetch = mockFetch(200, {
      messaging_product: "whatsapp",
      messages: [{ id: "wamid.ABC" }],
    });
    const result = await sendWhatsApp(input, { ...wa, fetch });
    expect(result).toEqual({ providerId: "wamid.ABC", status: "accepted" });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://graph.facebook.com/v23.0/123456789012345/messages");
    expect((init!.headers as Record<string, string>).authorization).toBe(
      `Bearer ${wa.accessToken}`,
    );
    const body = JSON.parse(String(init!.body));
    expect(body).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "51900000101",
      type: "template",
      template: {
        name: "ventana_semana",
        language: { code: "es" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "Rosa" },
              { type: "text", text: "Valentina" },
              { type: "text", text: "viernes 4 de junio" },
            ],
          },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [{ type: "text", text: TOKEN }],
          },
        ],
      },
      biz_opaque_callback_data: input.idempotencyKey,
    });
  });

  it("throttling and 5xx are retryable; recipient and template errors are not", async () => {
    const cases: [number, unknown, boolean][] = [
      [429, { error: { code: 130429 } }, true],
      [500, { error: { code: 1 } }, true],
      [400, { error: { code: 131026 } }, false],
      [400, { error: { code: 132001 } }, false],
      [401, { error: { code: 190 } }, false],
    ];
    for (const [status, body, retryable] of cases) {
      const error = await sendWhatsApp(input, { ...wa, fetch: mockFetch(status, body) }).catch(
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(MessengerError);
      expect((error as MessengerError).retryable).toBe(retryable);
      expect((error as MessengerError).uncertain).toBe(false);
    }
  });

  it("a timeout or cut connection is uncertain (never retried); an unreachable host is not", async () => {
    const timeout = vi.fn(async () => {
      throw new DOMException("timed out", "TimeoutError");
    });
    const t = (await sendWhatsApp(input, { ...wa, fetch: timeout }).catch(
      (e) => e,
    )) as MessengerError;
    expect(t.uncertain).toBe(true);
    const dns = vi.fn(async () => {
      throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
    });
    const d = (await sendWhatsApp(input, { ...wa, fetch: dns }).catch((e) => e)) as MessengerError;
    expect(d).toMatchObject({ uncertain: false, retryable: true });
  });

  it("a 200 without a message id is uncertain", async () => {
    const e = (await sendWhatsApp(input, { ...wa, fetch: mockFetch(200, {}) }).catch(
      (x) => x,
    )) as MessengerError;
    expect(e.uncertain).toBe(true);
  });
});

describe("e-mail HTTP adapter (contract, mocked HTTP)", () => {
  const email = { ...input, channel: "email" as const, to: "rosa.torres@familias.example.com" };
  const cfg = {
    provider: "resend" as const,
    apiKey: "re_test_not_real",
    from: "Familias Paradise <familias@example.com>",
  };

  it("posts subject, HTML and text with an idempotency key", async () => {
    const fetch = mockFetch(200, { id: "email-123" });
    expect(await sendEmail(email, { ...cfg, fetch })).toEqual({
      providerId: "email-123",
      status: "accepted",
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    const headers = init!.headers as Record<string, string>;
    expect(headers["idempotency-key"]).toBe(email.idempotencyKey);
    const body = JSON.parse(String(init!.body));
    expect(body.to).toEqual(["rosa.torres@familias.example.com"]);
    expect(body.subject).toBe("El Momento de la semana de Valentina");
    expect(body.html).toContain(email.variables.url);
    expect(body.text).toContain(email.variables.url);
  });

  it("429 and 5xx retry; 4xx does not; 409 means already accepted", async () => {
    expect(
      (
        (await sendEmail(email, { ...cfg, fetch: mockFetch(429, {}) }).catch(
          (e) => e,
        )) as MessengerError
      ).retryable,
    ).toBe(true);
    expect(
      (
        (await sendEmail(email, { ...cfg, fetch: mockFetch(422, {}) }).catch(
          (e) => e,
        )) as MessengerError
      ).retryable,
    ).toBe(false);
    expect((await sendEmail(email, { ...cfg, fetch: mockFetch(409, {}) })).status).toBe(
      "duplicate",
    );
  });

  it("an unconfigured channel fails without retry (the job falls back or reports)", async () => {
    const live = createLiveMessenger({ whatsapp: null, email: null });
    const e = (await live.send(input, {} as never).catch((x) => x)) as MessengerError;
    expect(e).toMatchObject({ code: "whatsapp_not_configured", retryable: false });
  });
});

describe("WhatsApp webhook", () => {
  const secret = "app-secret-for-tests-only-000";
  const sign = (raw: string) => `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  const payload = {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "1",
        changes: [
          {
            field: "messages",
            value: {
              statuses: [
                {
                  id: "wamid.A",
                  status: "delivered",
                  timestamp: "1811800800",
                  recipient_id: "51900000101",
                },
                {
                  id: "wamid.B",
                  status: "failed",
                  timestamp: "1811800860",
                  biz_opaque_callback_data: "ventana:k",
                  errors: [{ code: 131026, title: "x" }],
                },
                { id: "wamid.C", status: "deleted", timestamp: "1811800860" },
              ],
              messages: [{ from: "51900000101", text: { body: "never read" } }],
            },
          },
        ],
      },
    ],
  };

  it("accepts only a valid signature over the exact raw body", () => {
    const raw = JSON.stringify(payload);
    expect(verifyWebhookSignature(raw, sign(raw), secret)).toBe(true);
    expect(verifyWebhookSignature(`${raw} `, sign(raw), secret)).toBe(false);
    expect(verifyWebhookSignature(raw, null, secret)).toBe(false);
    expect(verifyWebhookSignature(raw, "sha256=zz", secret)).toBe(false);
  });

  it("maps statuses and ignores incoming messages and unknown statuses", () => {
    const s = parseStatusNotifications(payload);
    expect(s).toEqual([
      expect.objectContaining({ providerId: "wamid.A", status: "delivered" }),
      expect.objectContaining({
        providerId: "wamid.B",
        status: "failed",
        errorCode: "whatsapp_131026",
        retryable: false,
        reference: "ventana:k",
      }),
    ]);
    expect(parseStatusNotifications({ object: "page" })).toEqual([]);
    expect(parseStatusNotifications("nonsense")).toEqual([]);
  });

  it("the subscription handshake needs the verify token", () => {
    const ok = new URLSearchParams({
      "hub.mode": "subscribe",
      "hub.verify_token": "verify-token-0000000",
      "hub.challenge": "12345",
    });
    expect(verifySubscription(ok, "verify-token-0000000")).toBe("12345");
    ok.set("hub.verify_token", "wrong-token-00000000");
    expect(verifySubscription(ok, "verify-token-0000000")).toBeNull();
  });

  describe("route /api/webhooks/whatsapp", () => {
    const saved = { ...process.env };
    beforeAll(() => {
      process.env.WHATSAPP_APP_SECRET = secret;
      process.env.WHATSAPP_VERIFY_TOKEN = "verify-token-0000000";
      resetEnvCache();
    });
    afterAll(() => {
      process.env = saved;
      resetEnvCache();
    });

    it("refuses an unsigned or wrongly signed POST", async () => {
      const { POST } = await import("@/app/api/webhooks/whatsapp/route");
      const raw = JSON.stringify(payload);
      const bad = await POST(
        new Request("http://x/api/webhooks/whatsapp", { method: "POST", body: raw }),
      );
      expect(bad.status).toBe(401);
      const wrong = await POST(
        new Request("http://x/api/webhooks/whatsapp", {
          method: "POST",
          body: raw,
          headers: { "x-hub-signature-256": sign(`${raw}x`) },
        }),
      );
      expect(wrong.status).toBe(401);
    });

    it("answers the handshake", async () => {
      const { GET } = await import("@/app/api/webhooks/whatsapp/route");
      const res = await GET(
        new Request(
          "http://x/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-token-0000000&hub.challenge=987",
        ),
      );
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("987");
    });
  });
});

afterEach(() => vi.restoreAllMocks());
