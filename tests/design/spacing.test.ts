// Spacing keys that do not exist. globals.css resets Tailwind's spacing namespace to the
// token scale (4·8·12·16·24·32·48·64·96 → keys 1 2 3 4 6 8 12 16 24), so a class such as
// `py-5`, `size-5` or `h-11` compiles to nothing: the padding silently disappears. This
// guard reads the keys from the theme and lists every spacing or size class in src/ that
// uses another number.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
const keys = new Set([...css.matchAll(/--spacing-([a-z0-9.]+):/g)].map((m) => m[1]!));

const UTILITY =
  "p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|w|h|min-w|min-h|max-w|max-h|size|" +
  "inset(?:-[xy])?|top|right|bottom|left|start|end|translate-[xy]|basis|indent|scroll-[mp][xytrblse]?";
// A class token: optional variants and minus, the utility, a numeric key. Fractions
// (`w-1/2`), arbitrary values (`h-[56px]`) and named keys are not spacing keys.
const CLASS = new RegExp(`(?<![\\w-])-?(${UTILITY})-(\\d+(?:\\.\\d+)?|px)(?![\\w./\\[-])`, "g");

/**
 * Files another change is still fixing. Leave empty: a file listed here is a known debt,
 * not an exception.
 */
const PENDING = new Set<string>([]);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

function offenders(): string[] {
  const found: string[] = [];
  for (const file of sources(join(root, "src"))) {
    const rel = relative(root, file);
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const m of line.matchAll(CLASS)) {
          if (!keys.has(m[2]!)) found.push(`${rel}:${i + 1} ${m[0]}`);
        }
      });
  }
  return found;
}

describe("spacing classes exist in the theme", () => {
  it("reads the token scale from globals.css", () => {
    expect([...keys].sort()).toEqual(["0", "1", "12", "16", "2", "24", "3", "4", "6", "8", "px"]);
  });

  it("no spacing or size class uses a key the theme does not have", () => {
    const all = offenders();
    const blocking = all.filter((o) => !PENDING.has(o.split(":")[0]!));
    expect(blocking, `Not on the spacing scale (compiles to nothing):\n${all.join("\n")}`).toEqual(
      [],
    );
  });

  it("catches the classes that used to slip through", () => {
    const probe = "py-5 size-5 pl-5 h-11 -mt-7 md:gap-10 w-1/2 h-[56px] px-6 size-2 max-w-(--x)";
    const hits = [...probe.matchAll(CLASS)].filter((m) => !keys.has(m[2]!)).map((m) => m[0]);
    expect(hits).toEqual(["py-5", "size-5", "pl-5", "h-11", "-mt-7", "gap-10"]);
  });
});
