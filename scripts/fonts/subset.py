"""Re-subset the vendored woff2 faces in src/app/fonts (premium pass, Dec 2026).

Source: the @fontsource "latin" woff2 files in node_modules (OFL 1.1). Kept: Latin-1
(U+0020-00FF, which holds º ª « » á é í ó ú ñ ü ¿ ¡ · and NBSP), General Punctuation
(U+2000-206F: ’ “ ” – — … and the thin spaces), € ™ −, and ↑ ↓
(staff keyboard hints; they were in the source subset). Only the OpenType features the
product uses survive. U+202F (narrow no-break space) is missing from the sources; it is
mapped to the thin space where the face has one, else to the no-break space, so text that
carries it never falls back to another font.

Run with fontTools (not a project dependency):
  python scripts/fonts/subset.py   # from the repository root
"""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/app/fonts"
FONTSOURCE = ROOT / "node_modules/@fontsource"

FACES = {
    "cormorant-garamond": ["500-normal", "600-normal", "500-italic", "600-italic"],
    "hanken-grotesk": ["400-normal", "500-normal", "600-normal"],
    "dm-mono": ["400-normal", "500-normal"],
}
UNICODES = [*range(0x20, 0x7F), *range(0xA0, 0x100), *range(0x2000, 0x2070), 0x20AC, 0x2122, 0x2191, 0x2193, 0x2212]
FEATURES = ["kern", "liga", "calt", "lnum", "tnum", "pnum", "frac", "case", "locl", "ccmp"]


def build(family: str, face: str) -> None:
    src = FONTSOURCE / family / "files" / f"{family}-latin-{face}.woff2"
    dst = OUT / f"{family}-latin-{face}.woff2"
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = FEATURES
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # keep copyright and licence
    options.hinting = False
    options.notdef_outline = True
    options.drop_tables += ["STAT", "gasp", "prep", "fpgm", "cvt "]
    font = TTFont(src)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=UNICODES)
    subsetter.subset(font)
    cmap = font.getBestCmap()
    if 0x202F not in cmap:
        target = cmap.get(0x2009) or cmap[0xA0]
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[0x202F] = target
    font.flavor = "woff2"
    font.save(dst)
    print(f"{dst.name}: {src.stat().st_size} -> {dst.stat().st_size} bytes")


for family, faces in FACES.items():
    for face in faces:
        build(family, face)
