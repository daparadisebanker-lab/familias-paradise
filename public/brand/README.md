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

Not copied on purpose:
- `primary-logo.svg` and `primary-sello.svg`: old artwork that still reads «Paradise Primary».
- The BEST English Centre and Cambridge English Authorised Exam Centre logos: they appear only together, on the public site's English page, never in this app.

Fonts: Uncut Sans, the brand typeface, is in `src/app/fonts/` as Latin woff2 subsets (SIL OFL 1.1; see `src/app/fonts/OFL.txt`). It is not wired in yet. Switching from Hanken Grotesk adds about 12 KB to the family window page, which is at 294 of its 300 KB budget.
