import { afterAll, beforeAll, expect, it } from "vitest";

import { createDatabaseMediaStore } from "@/lib/ports/media-database";
import { verifyMediaSignature } from "@/lib/ports/media";

import { freshDb, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb({ seeded: false });
});
afterAll(() => db.close());

it("stores, replaces, reads and deletes an object; signs URLs like the other stores", async () => {
  const store = createDatabaseMediaStore();
  const key = "windows/test/photo.webp";
  expect(await store.get(key)).toBeNull();
  await store.put(key, new Uint8Array([1, 2, 3]), "image/webp");
  await store.put(key, new Uint8Array([4, 5, 6, 7]), "image/png");
  const got = await store.get(key);
  expect(got?.contentType).toBe("image/png");
  expect([...(got?.bytes ?? [])]).toEqual([4, 5, 6, 7]);
  await store.delete(key);
  expect(await store.get(key)).toBeNull();

  const now = new Date("2026-05-21T12:00:00Z");
  const url = new URL(store.signedUrl(key, { now }), "http://x");
  expect(url.pathname).toBe(`/media/${key}`);
  expect(
    verifyMediaSignature(
      key,
      Number(url.searchParams.get("exp")),
      url.searchParams.get("sig")!,
      now,
    ),
  ).toBe(true);
});

it("refuses an unsafe key before touching the database", async () => {
  await expect(createDatabaseMediaStore().put("../x", new Uint8Array(), "a/b")).rejects.toThrow(
    "media_key_invalid",
  );
});
