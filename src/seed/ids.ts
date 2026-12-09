import { createHash } from "node:crypto";

/**
 * Deterministic UUIDs for seed rows: the same name always gives the same id, so the seed
 * is idempotent and tests can refer to people by name (SEED.students.valentina).
 */
export function seedId(name: string): string {
  const h = createHash("sha256").update(`familias-paradise-seed:${name}`).digest("hex");
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
