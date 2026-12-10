import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { hmacHex, safeEqualHex } from "@/lib/crypto";

/**
 * MediaStore port: private audio and images (E2-07). Objects are never public; the app
 * hands out short-lived signed URLs after a row-level-security-checked read of the row
 * that references the object. Keys look like "windows/<uuid>/photo.webp".
 */
export interface StoredObject {
  bytes: Uint8Array;
  contentType: string;
}

export interface MediaStore {
  readonly name: string;
  put(key: string, bytes: Uint8Array, contentType: string): Promise<{ path: string }>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
  /** A URL valid for `ttlSeconds` (default 300) that serves the object inline. */
  signedUrl(key: string, options?: { ttlSeconds?: number; now?: Date }): string;
}

export const MEDIA_ROUTE = "/media";
const KEY = /^[a-z0-9][a-z0-9/_.-]{2,280}$/;

export function assertKey(key: string): void {
  if (!KEY.test(key) || key.includes("..") || key.includes("//")) {
    throw new Error("media_key_invalid");
  }
}

/** Signature over key and expiry; verified by src/app/media/[...key]/route.ts. */
export function signMediaKey(key: string, expiresAtSeconds: number): string {
  return hmacHex("media-url", `${key}\n${expiresAtSeconds}`);
}

export function verifyMediaSignature(key: string, exp: number, sig: string, now: Date): boolean {
  if (!Number.isInteger(exp) || exp < Math.floor(now.getTime() / 1000)) return false;
  if (!/^[0-9a-f]{64}$/.test(sig)) return false;
  return safeEqualHex(signMediaKey(key, exp), sig);
}

export function signMediaUrl(key: string, ttlSeconds: number, now: Date): string {
  assertKey(key);
  const exp = Math.floor(now.getTime() / 1000) + ttlSeconds;
  return `${MEDIA_ROUTE}/${key}?exp=${exp}&sig=${signMediaKey(key, exp)}`;
}

/** Local filesystem adapter under MEDIA_DIR (gitignored `.data/media`). */
export function createLocalMediaStore(dir: string): MediaStore {
  const root = path.resolve(dir);
  const file = (key: string) => {
    assertKey(key);
    const full = path.resolve(root, key);
    if (!full.startsWith(root + path.sep)) throw new Error("media_key_invalid");
    return full;
  };
  return {
    name: "local",
    async put(key, bytes, contentType) {
      const full = file(key);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, bytes);
      await writeFile(`${full}.meta.json`, JSON.stringify({ contentType }));
      return { path: key };
    },
    async get(key) {
      const full = file(key);
      try {
        const [bytes, meta] = await Promise.all([
          readFile(full),
          readFile(`${full}.meta.json`, "utf8").catch(
            () => '{"contentType":"application/octet-stream"}',
          ),
        ]);
        return {
          bytes: new Uint8Array(bytes),
          contentType: (JSON.parse(meta) as StoredObject).contentType,
        };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async delete(key) {
      const full = file(key);
      await rm(full, { force: true });
      await rm(`${full}.meta.json`, { force: true });
    },
    signedUrl(key, options) {
      return signMediaUrl(key, options?.ttlSeconds ?? 300, options?.now ?? new Date());
    },
  };
}

/** In-memory adapter (tests). */
export function createMemoryMediaStore(): MediaStore & { keys(): string[] } {
  const objects = new Map<string, StoredObject>();
  return {
    name: "memory",
    async put(key, bytes, contentType) {
      assertKey(key);
      objects.set(key, { bytes, contentType });
      return { path: key };
    },
    async get(key) {
      return objects.get(key) ?? null;
    },
    async delete(key) {
      objects.delete(key);
    },
    signedUrl(key, options) {
      return signMediaUrl(key, options?.ttlSeconds ?? 300, options?.now ?? new Date());
    },
    keys: () => [...objects.keys()].sort(),
  };
}
