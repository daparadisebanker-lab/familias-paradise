// Render the PNG app icons from the SVGs that scripts/brand/wordmark.py writes:
//   public/icon-192.png, public/icon-512.png       ← public/icon.svg ("any")
//   public/icon-maskable-512.png                   ← public/icon-maskable.svg (safe zone kept)
//   public/apple-touch-icon.png (180 px)           ← public/icon.svg, full bleed (iOS rounds it)
// and the same four for «Staff Paradise», prefixed `staff-`.
// With Chromium through Playwright (pre-installed in the environment, not a dependency), on
// night, so the PNGs carry no transparency. Run from the repository root:
//   node scripts/brand/icons.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = fileURLToPath(new URL("../..", import.meta.url));
const pub = (name) => join(root, "public", name);
const NIGHT = "#28282B";

const jobs = ["", "staff-"].flatMap((prefix) => {
  const any = readFileSync(pub(`${prefix}icon.svg`), "utf8");
  const maskable = readFileSync(pub(`${prefix}icon-maskable.svg`), "utf8");
  // iOS masks the icon itself: give it the square, without the 2 px-token corner.
  const fullBleed = any.replace(/ rx="\d+"/, "");
  return [
    { svg: any, size: 192, out: `${prefix}icon-192.png` },
    { svg: any, size: 512, out: `${prefix}icon-512.png` },
    { svg: maskable, size: 512, out: `${prefix}icon-maskable-512.png` },
    { svg: fullBleed, size: 180, out: `${prefix}apple-touch-icon.png` },
  ];
});

const browser = await chromium.launch();
for (const { svg, size, out } of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  await page.setContent(
    `<body style="margin:0;background:${NIGHT}"><img src="${src}" width="${size}" height="${size}" style="display:block"></body>`,
  );
  await page.locator("img").evaluate((img) => img.decode());
  await page.screenshot({ path: pub(out), clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log(`${out} ${size}×${size}`);
}
await browser.close();
