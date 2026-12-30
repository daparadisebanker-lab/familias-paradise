import { deriveKey } from "@/lib/crypto";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A visiting family's link: the invitation's id and a 192-bit signature over it and its link
 * version. Nothing secret is stored, so the team can show the link again, and raising the
 * version ends the old one.
 */
const sign = (id: string, version: number) =>
  createHmac("sha256", deriveKey("admission-link"))
    .update(`${id}:${version}`)
    .digest()
    .subarray(0, 24);

export function invitationToken(id: string, version: number): string {
  return (
    Buffer.from(id.replaceAll("-", ""), "hex").toString("base64url") +
    sign(id, version).toString("base64url")
  );
}

/** The id a token names, before its signature is checked against the row's version. */
export function tokenId(token: string): string | null {
  if (!/^[A-Za-z0-9_-]{54}$/.test(token)) return null;
  const hex = Buffer.from(token.slice(0, 22), "base64url").toString("hex");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

export function tokenMatches(token: string, id: string, version: number): boolean {
  const given = Buffer.from(token.slice(22), "base64url");
  const right = sign(id, version);
  return given.length === right.length && timingSafeEqual(given, right);
}
