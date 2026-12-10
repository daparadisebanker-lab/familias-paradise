import { asSystem, runAsSystem, type Driver, type Tx } from "@/lib/db";

import { assertKey, signMediaUrl, type MediaStore, type StoredObject } from "./media";

/**
 * MEDIA_STORE=database: objects as rows of public.media_objects (migration 0008). For a
 * hosted demo without object storage, where the filesystem does not persist. Only the
 * system reads or writes the table; callers reach an object through a signed URL.
 */
export function createDatabaseMediaStore(driver?: Driver): MediaStore {
  // Scripts (seed) pass the driver they hold; the app uses the process driver.
  const system = <T>(reason: string, fn: (tx: Tx) => Promise<T>) =>
    driver ? runAsSystem(driver, reason, fn) : asSystem(reason, fn);
  return {
    name: "database",
    async put(key, bytes, contentType) {
      assertKey(key);
      await system("media.put", (tx) =>
        tx.query(
          `insert into public.media_objects (key, content_type, bytes) values ($1, $2, $3)
           on conflict (key) do update set content_type = excluded.content_type, bytes = excluded.bytes`,
          [key, contentType, Buffer.from(bytes)],
        ),
      );
      return { path: key };
    },
    async get(key) {
      assertKey(key);
      const row = await system("media.get", (tx) =>
        tx.maybeOne<{ content_type: string; bytes: Uint8Array }>(
          "select content_type, bytes from public.media_objects where key = $1",
          [key],
        ),
      );
      if (!row) return null;
      return { bytes: new Uint8Array(row.bytes), contentType: row.content_type } as StoredObject;
    },
    async delete(key) {
      assertKey(key);
      await system("media.delete", (tx) =>
        tx.query("delete from public.media_objects where key = $1", [key]),
      );
    },
    signedUrl(key, options) {
      return signMediaUrl(key, options?.ttlSeconds ?? 300, options?.now ?? new Date());
    },
  };
}
