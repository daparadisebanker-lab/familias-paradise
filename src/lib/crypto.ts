import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { authSecret } from "@/lib/env";

/**
 * Small server-only crypto helpers. One AUTH_SECRET; a separate key per purpose, derived
 * with HMAC so that a leak of one digest type says nothing about another.
 */
export type KeyPurpose =
  | "session"
  | "auth-code"
  | "access-link"
  | "admission-link"
  | "destination"
  | "media-url"
  // Live demo view links (src/lib/demo/link.ts); refused outside demo mode.
  | "demo-view";

export function deriveKey(purpose: KeyPurpose, secret = authSecret()): Buffer {
  return createHmac("sha256", secret).update(`familias-paradise:${purpose}:v1`).digest();
}

export function hmacHex(purpose: KeyPurpose, value: string): string {
  return createHmac("sha256", deriveKey(purpose)).update(value).digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** URL-safe random token with `bytes` of entropy (default 32 → 256 bits). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Uniform numeric code, zero-padded ("048213"). */
export function randomDigits(length = 6): string {
  return String(randomInt(0, 10 ** length)).padStart(length, "0");
}
