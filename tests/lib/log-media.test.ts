import { describe, expect, it } from "vitest";

import { errorCode, scrub } from "@/lib/log";
import {
  assertKey,
  createMemoryMediaStore,
  signMediaKey,
  verifyMediaSignature,
} from "@/lib/ports/media";

describe("log scrubbing", () => {
  it("drops fields that could carry personal or child content", () => {
    const out = scrub({
      moment: "Midió la sombra",
      email: "a@b.pe",
      phone: "+51900000101",
      transcript: "x",
      windowId: "w1",
      count: 3,
    });
    expect(out).toEqual({
      moment: "[redacted]",
      email: "[redacted]",
      phone: "[redacted]",
      transcript: "[redacted]",
      windowId: "w1",
      count: 3,
    });
  });
  it("masks e-mail addresses and phone numbers inside other values", () => {
    expect(scrub({ detail: "sent to rosa@familias.example.com and +51 900 000 101" }).detail).toBe(
      "sent to [email] and [phone]",
    );
  });
  it("never logs nested objects", () => {
    expect(scrub({ payload: { text: "x" }, list: [1, 2] })).toEqual({
      payload: "[object]",
      list: "[array:2]",
    });
  });
  it("extracts codes, never messages", () => {
    expect(errorCode(new Error("approval_stale: the window changed"))).toBe("approval_stale");
    expect(errorCode({ code: "42501", message: "Permission denied for table windows" })).toBe(
      "42501",
    );
    expect(errorCode("x")).toBe("unknown");
  });
});

describe("media", () => {
  const now = new Date("2027-05-28T21:00:00Z");
  const exp = Math.floor(now.getTime() / 1000) + 300;

  it("signed URLs verify for the same key until they expire", () => {
    const sig = signMediaKey("ventanas/abc.webp", exp);
    expect(verifyMediaSignature("ventanas/abc.webp", exp, sig, now)).toBe(true);
    expect(verifyMediaSignature("ventanas/abd.webp", exp, sig, now)).toBe(false);
    expect(verifyMediaSignature("ventanas/abc.webp", exp + 1, sig, now)).toBe(false);
    expect(verifyMediaSignature("ventanas/abc.webp", exp, sig, new Date((exp + 1) * 1000))).toBe(
      false,
    );
    expect(verifyMediaSignature("ventanas/abc.webp", exp, "zz", now)).toBe(false);
  });
  it("refuses keys that could escape the store", () => {
    expect(() => assertKey("../etc/passwd")).toThrow();
    expect(() => assertKey("ventanas/../../x")).toThrow();
    expect(() => assertKey("/abs/path")).toThrow();
    expect(() => assertKey("ventanas//x")).toThrow();
    expect(() => assertKey("ventanas/ok-1.webp")).not.toThrow();
  });
  it("the memory store round-trips and signs", async () => {
    const store = createMemoryMediaStore();
    await store.put("seed/x.webp", new Uint8Array([1, 2, 3]), "image/webp");
    const got = await store.get("seed/x.webp");
    expect(got && [...got.bytes]).toEqual([1, 2, 3]);
    const url = store.signedUrl("seed/x.webp", { ttlSeconds: 60, now });
    expect(url).toMatch(/^\/media\/seed\/x\.webp\?exp=\d+&sig=[0-9a-f]{64}$/);
  });
});
