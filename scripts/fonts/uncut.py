"""Build the Uncut Sans faces and the ordinals-only faces in src/app/fonts.

Uncut Sans (Kasper Nordkvist, SIL OFL 1.1, no Reserved Font Name) has no «º» (U+00BA) or
«ª» (U+00AA), and Spanish needs them in every «4.º B». This script writes two sets of files
so src/app/typeface.ts can choose where those two characters come from:

1. uncut-sans-latin-{400,500,600}-normal.woff2: Latin subsets of Uncut Sans with «º» and «ª»
   derived from Uncut's own «o» and «a», scaled to 62 % and raised so their tops meet Uncut's
   superior figures (¹ ² ³), without an underline (as Hanken Grotesk draws them). Scaling
   thins the strokes, so each face takes the letters from the next heavier master. The files are a
   modified version of the font; the family name inside them is "Uncut Sans Paradise".

2. ordinals-hanken-{400,500,600}-normal.woff2: Hanken Grotesk cut down to «º» and «ª» only
   (a few hundred bytes each), for the "hanken" ordinal source.

Sources: the repository's public/fonts/UncutSans-*.woff (the public site's copy) and the
@fontsource Hanken Grotesk files in node_modules. Run with fontTools (not a dependency):
  python scripts/fonts/uncut.py   # from the repository root
"""

from pathlib import Path

from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/app/fonts"
UNCUT = ROOT.parent / "public/fonts"
FONTSOURCE = ROOT / "node_modules/@fontsource"

WEIGHTS = {"400": "Regular", "500": "Medium", "600": "Semibold"}
# Master the ordinal letters are taken from: one step heavier than the face, so that after
# scaling their strokes sit close to the face's own (judged by eye at 16 and 38 px).
DONOR = {"Regular": "Medium", "Medium": "Semibold", "Semibold": "Bold"}
# Raised letters at 62 % of the lowercase, tops aligned with the superior figures (¹ ² ³).
LETTER_SCALE = 0.62
UNICODES = [*range(0x20, 0x7F), *range(0xA0, 0x100), *range(0x2000, 0x2070), 0x20AC, 0x2122, 0x2191, 0x2193, 0x2212]
FEATURES = ["kern", "liga", "calt", "lnum", "tnum", "pnum", "frac", "case", "locl", "ccmp"]
ORDINALS = {0xBA: ("ordmasculine", "o"), 0xAA: ("ordfeminine", "a")}
FAMILY = "Uncut Sans Paradise"


def bounds(glyph_set, name):
    pen = BoundsPen(glyph_set)
    glyph_set[name].draw(pen)
    return pen.bounds


def subset_font(font: TTFont, unicodes) -> None:
    options = subset.Options()
    options.layout_features = FEATURES
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.hinting = False
    options.notdef_outline = True
    options.drop_tables += ["STAT", "gasp", "prep", "fpgm", "cvt "]
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(font)


def add_ordinals(font: TTFont, donor: TTFont) -> None:
    """Add «º» and «ª» to a CFF font, drawn from the donor's «o» and «a»."""
    target_set = font.getGlyphSet()
    donor_set = donor.getGlyphSet()
    # Superior figures give the scale and the height: «¹» against «1».
    sup = bounds(target_set, "uni00B9")
    scale = LETTER_SCALE
    x_height_top = bounds(donor_set, "o")[3]
    cff = font["CFF "].cff
    top = cff.topDictIndex[0]
    char_strings = top.CharStrings
    order = font.getGlyphOrder()
    for codepoint, (name, source) in ORDINALS.items():
        src_bounds = bounds(donor_set, source)
        # Top of the raised letter meets the top of the superior figures.
        dy = sup[3] - x_height_top * scale
        side = sup[0]  # superior figures keep the regular side bearing
        dx = side - src_bounds[0] * scale
        width = round((src_bounds[2] - src_bounds[0]) * scale + 2 * side)
        pen = T2CharStringPen(width, None)
        donor_set[source].draw(TransformPen(pen, (scale, 0, 0, scale, dx, dy)))
        charstring = pen.getCharString(private=top.Private, globalSubrs=cff.GlobalSubrs)
        char_strings.charStringsIndex.append(charstring)
        char_strings.charStrings[name] = len(char_strings.charStringsIndex) - 1
        top.charset.append(name)
        order.append(name)
        font["hmtx"][name] = (width, side)
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[codepoint] = name
    font.setGlyphOrder(order)
    font["maxp"].numGlyphs = len(order)


def rename(font: TTFont, weight_name: str) -> None:
    for record in font["name"].names:
        if record.nameID in (1, 16):
            record.string = FAMILY
        elif record.nameID == 4:
            record.string = f"{FAMILY} {weight_name}"
        elif record.nameID == 6:
            record.string = f"UncutSansParadise-{weight_name}"
    font["CFF "].cff.fontNames = [f"UncutSansParadise-{weight_name}"]


def build_uncut() -> None:
    for weight, name in WEIGHTS.items():
        donor = TTFont(UNCUT / f"UncutSans-{DONOR[name]}.woff")
        src = UNCUT / f"UncutSans-{name}.woff"
        dst = OUT / f"uncut-sans-latin-{weight}-normal.woff2"
        font = TTFont(src)
        subset_font(font, UNICODES)
        add_ordinals(font, donor)
        cmap = font.getBestCmap()
        if 0x202F not in cmap:
            target = cmap.get(0x2009) or cmap[0xA0]
            for table in font["cmap"].tables:
                if table.isUnicode():
                    table.cmap[0x202F] = target
        rename(font, name)
        font.flavor = "woff2"
        font.save(dst)
        print(f"{dst.name}: {dst.stat().st_size} bytes")


def build_hanken_ordinals() -> None:
    for weight in WEIGHTS:
        src = FONTSOURCE / "hanken-grotesk/files" / f"hanken-grotesk-latin-{weight}-normal.woff2"
        dst = OUT / f"ordinals-hanken-{weight}-normal.woff2"
        font = TTFont(src)
        subset_font(font, list(ORDINALS))
        font.flavor = "woff2"
        font.save(dst)
        print(f"{dst.name}: {dst.stat().st_size} bytes")


build_uncut()
build_hanken_ordinals()
