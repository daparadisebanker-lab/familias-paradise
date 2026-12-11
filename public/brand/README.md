# Brand assets

Copied on 10 Dec 2026 from the public-site repository (`public/brand/`), where `content/assets-manifest.json` holds their alt texts. Copies, not links, so this app stays splittable into its own repository. If the school updates an artwork, update both copies.

| File | Alt text | Notes |
|---|---|---|
| `paradise-imagotipo.svg` | Paradise International College | Official imagotype, night `#28282B`. For ground and paper. |
| `paradise-imagotipo-blanco.svg` | Paradise International College | The same in white, for night surfaces. |
| `etapas/early-years-logo.svg` | Paradise Early Years | |
| `etapas/early-years-sello.svg` | Paradise Early Years | Compact seal. |
| `etapas/global-primary-logo.svg` | Paradise Global Primary | Rebuilt from the official artwork (28 Nov 2026). |
| `etapas/global-secondary-logo.svg` | Paradise Global Secondary | Rebuilt from the official artwork (28 Nov 2026). |
| `etapas/marca-early-years.svg`, `marca-primary.svg`, `marca-global-secondary.svg` | (decorative, `alt=""`) | The stage mark: a square with a stepped corner in the stage accent. |
| `programas/paradise-ascend.svg` | Paradise Ascend | Global Secondary only. |
| `programas/paradise-social-club.png` | Paradise Social Club | |
| `programas/little-researchers.png` | Little Researchers, by Paradise International College | Early Years only. |
| `pavito/*.png` | Pavito, la mascota de Paradise | 340–670 KB each. Never on family window pages (300 KB budget). Serve through `next/image` only. |
| `patrones/*.svg` | (decorative) | Stage patterns from the public site. |

## Familias Paradise wordmark (`familias/`)

These files are made in this repository and are not copied from the school's artwork. `scripts/brand/wordmark.py` writes them from the font files, with the text in outlines. Never edit them by hand. DESIGN_GUIDE §2, Wordmark, has the typeface finding, clear space, minimum sizes and don'ts.

| File | Alt text | Notes |
|---|---|---|
| `familias/familias-apilado-crema.svg`, `-noche.svg` | Familias Paradise | Stacked: «Familias» (Montserrat Regular) over «Paradise» (Montserrat Bold, +7/1000 em), the logotype's faces and spacing. The top bar's form. Minimum 22 px / 6 mm high. |
| `familias/familias-horizontal-crema.svg`, `-noche.svg` | Familias Paradise | One line. Minimum 11 px / 3 mm high. |
| `familias/familias-con-imagotipo-crema.svg`, `-noche.svg` | Familias Paradise · Paradise International College | The official imagotype, unchanged in paths and colour (the night file uses `paradise-imagotipo-blanco.svg`, white, with white words), a hairline, then the stacked wordmark. Minimum 48 px / 13 mm high. |
| `familias/familias-icono-crema.svg`, `-noche.svg` | Familias Paradise | App icon. `public/icon.svg`, `icon-maskable.svg` and the PNG icons are the night version (`scripts/brand/icons.mjs`). |

`-crema` files have night ink (`#28282B`) for ground and paper. `-noche` files have `--on-night` ink (`#F1ECE0`) for night, except the night lockup, which is white. Backgrounds are transparent, except on the icons. In the app, use `<Wordmark />` or `<WordmarkLine />` (inline, `currentColor`), not these files.

Not copied on purpose:
- `primary-logo.svg` and `primary-sello.svg`: old artwork that still reads «Paradise Primary».
- The BEST English Centre and Cambridge English Authorised Exam Centre logos: they appear only together, on the public site's English page, never in this app.

Wordmark font: Montserrat Regular and Bold, the typeface of the imagotype's logotype, in `scripts/brand/fonts/` with their licence (SIL OFL 1.1, no Reserved Font Name). Only `scripts/brand/wordmark.py` reads them; they are never served.

Fonts: Uncut Sans, the brand typeface, is in `src/app/fonts/` (SIL OFL 1.1; see `src/app/fonts/OFL.txt`). Whether the interface uses it is one setting in `src/app/typeface.ts`; see DESIGN_GUIDE §2.
