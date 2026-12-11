// The school's website photos (src/content/photos.ts): every entry points at a file that
// exists with the size it declares, says «what» without naming anyone, and every file in
// public/photos/web is registered. The stage helper never returns one child alone.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { PHOTO_LIST, PHOTOS, stagePhoto } from "@/content/photos";
import { STAGES } from "@/lib/domain/enums";
import { FAMILIES, SECTIONS, STAFF } from "@/seed/data";

const root = join(import.meta.dirname, "..", "..");
const dir = join(root, "public", "photos", "web");

describe("school photos", () => {
  it("are listed once each, sorted by id", () => {
    const ids = PHOTO_LIST.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...ids].sort());
  });

  it("match their files: same name, declared size, at most 1600 px", async () => {
    for (const p of PHOTO_LIST) {
      expect(p.src).toBe(`/photos/web/${p.id}.jpg`);
      const meta = await sharp(readFileSync(join(dir, `${p.id}.jpg`))).metadata();
      expect([meta.width, meta.height], p.id).toEqual([p.width, p.height]);
      expect(Math.max(p.width, p.height), p.id).toBeLessThanOrEqual(1600);
    }
  });

  it("register every file in public/photos/web (only the photos in use are copied)", () => {
    const files = readdirSync(dir).filter((f) => !f.startsWith("."));
    expect(files.sort()).toEqual(PHOTO_LIST.map((p) => `${p.id}.jpg`).sort());
  });

  it("have alt text and a caption that name no one", () => {
    const names = [
      ...STAFF.flatMap((s) => [s.displayName, s.fullName]),
      ...FAMILIES.map((f) => f.fullName),
      ...SECTIONS.flatMap((s) => s.students.map((st) => st.first)),
    ];
    for (const p of PHOTO_LIST) {
      expect(p.alt.length, p.id).toBeGreaterThan(10);
      expect(p.caption.length, p.id).toBeGreaterThan(5);
      for (const n of names) {
        expect(p.alt.includes(n) || p.caption.includes(n), `${p.id} names ${n}`).toBe(false);
      }
      if (p.focus) expect(p.focus, p.id).toMatch(/^\d{1,3}% \d{1,3}%$/);
    }
  });

  it("give each stage a group photo of that stage", () => {
    for (const stage of STAGES) {
      const p = stagePhoto(stage);
      expect(PHOTOS[p.id as keyof typeof PHOTOS]).toBe(p);
      expect(p.width, stage).toBeGreaterThanOrEqual(768);
    }
    expect(stagePhoto("early_years").caption).toMatch(/^Early Years/);
    expect(stagePhoto("global_primary").caption).toMatch(/^Global Primary/);
    expect(stagePhoto("global_secondary").caption).toMatch(/^Global Secondary/);
  });
});
