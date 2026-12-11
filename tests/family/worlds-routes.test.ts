import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Every page of one child lives inside that child's stage world (DESIGN_GUIDE §13): the
 * segment's layout renders the world (WorldLayout: the guard, the host bar, the StageScope,
 * the band or the threshold), so its loading skeleton is drawn inside the world too, and the
 * door's morph finds its threshold at once. The family spaces stay on the host.
 */
const root = join(__dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

const PER_CHILD = [
  ["espacios", "place={null}"],
  ["bienestar", 'place="bienestar"'],
  ["aprendizajes", 'place="aprendizajes"'],
  ["mapa", 'place="mapa"'],
  ["futuro", 'place="futuro"'],
  ["ascend", 'place="futuro"'],
  ["resumen", 'place="resumen"'],
  ["hilo", 'place="hilo"'],
] as const;

describe("a child's routes live in the child's world", () => {
  it.each(PER_CHILD)("/%s/[studentId] has the world layout (%s)", (segment, place) => {
    const dir = `src/app/(familia)/${segment}/[studentId]`;
    const layout = read(`${dir}/layout.tsx`);
    expect(layout).toMatch(/<WorldLayout\b/);
    expect(layout).toContain(place);
    // The layout stays small: the guard and the frame are in WorldLayout.
    expect(layout.split("\n").length).toBeLessThan(40);
    const loading = read(`${dir}/loading.tsx`);
    expect(loading).toMatch(/WorldSpaceSkeleton|WorldPanelsSkeleton/);
    // No page of the world brings its own stage frame or a second spaces nav.
    const page = read(`${dir}/page.tsx`);
    expect(page).not.toMatch(/<Page\s+stage=/);
    expect(page).not.toMatch(/<SpacesNav\b/);
  });

  it("Ascend is for Global Secondary only, at the layout", () => {
    expect(read("src/app/(familia)/ascend/[studentId]/layout.tsx")).toContain(
      'only="global_secondary"',
    );
  });

  it("the family spaces stay on the host (no world, no layout of one child)", () => {
    for (const segment of ["comunicacion", "ruta", "comunidad", "calendario"]) {
      const dir = `src/app/(familia)/${segment}`;
      expect(existsSync(`${join(root, dir)}/layout.tsx`)).toBe(false);
      expect(read(`${dir}/page.tsx`)).not.toMatch(/StageScope|WorldLayout|ChildWorldShell/);
    }
  });

  it("the family layout is untouched by the worlds", () => {
    expect(read("src/app/(familia)/layout.tsx")).not.toMatch(/StageScope|data-stage/);
  });
});
