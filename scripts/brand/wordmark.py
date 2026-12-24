"""Build the «Familias Paradise» and «Staff Paradise» wordmark sets (DESIGN_GUIDE §2, Wordmark).

The text is converted to outlines here, once, so no artwork depends on a font being
installed. Writes:

- public/brand/familias/familias-{horizontal,apilado,con-imagotipo,icono}-{crema,noche}.svg
- public/icon.svg and public/icon-maskable.svg (the app icon, night)
- the same for the school's team: public/brand/staff/staff-*.svg, public/staff-icon.svg and
  staff-icon-maskable.svg, src/components/ui/wordmark-staff.ts (stacked only)
- src/components/ui/wordmark-{stacked,horizontal}.ts (the outlines <Wordmark> and
  <WordmarkLine> draw inline)

The PNG icons are rendered from the two icon SVGs by scripts/brand/icons.mjs.

Typeface. The Paradise logotype in the official imagotype is Montserrat: Bold for
«Paradise», Regular for «International College» (DESIGN_GUIDE §2, Wordmark). The wordmark
uses the same faces with the same spacing: «Paradise» Bold tracked +7/1000 em, «Familias»
Regular untracked, the values fitted to the imagotype's own letters. The font files are in
scripts/brand/fonts (used only here; the interface typeface stays Uncut Sans and
Montserrat is never loaded as a web font). `--font-dir`, `--faces` and `--tracking` take
another pair without touching the layout below.

Licence. Montserrat (The Montserrat Project Authors, github.com/JulietaUla/Montserrat) is
SIL OFL 1.1 with no Reserved Font Name (scripts/brand/fonts/OFL.txt). The OFL lets a font
be used for artwork such as a logo; outlines in an SVG are a document made with the font,
not a copy of the Font Software.

Run with fontTools and uharfbuzz (not project dependencies), from the repository root:
  python scripts/brand/wordmark.py
"""

from __future__ import annotations

import argparse
import io
import math
import re
from dataclasses import dataclass
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / "public/brand"
PUBLIC = ROOT / "public"
TS_DIR = ROOT / "src/components/ui"

# Design tokens (design/tokens.css): --night, --ground (= --on-night).
NIGHT = "#28282B"
CREAM = "#F1ECE0"

# The official imagotype (public/brand/paradise-imagotipo.svg), measured from its paths in
# its own units: the cap height of «Paradise», the baselines of «International» and
# «College», and the stem of «International»'s «I» (the hairline's weight).
IMAGOTYPE_FILE = ROOT / "public/brand/paradise-imagotipo.svg"
IMAGOTYPE_WHITE_FILE = ROOT / "public/brand/paradise-imagotipo-blanco.svg"
WHITE = "#FFFFFF"  # the official white imagotype's fill
LOCKUP_NIGHT_WORDS = WHITE
IMAGOTYPE = {
    "paradise_cap_top": 2973,
    "international_baseline": 5252,
    "college_baseline": 6425,
    "stem": 83,
}

# Layout, in font units of a 1000-unit em (the faces' cap height is 700).
CAP = 700
LEADING = 930  # stacked: baseline to baseline, 1.33 × cap, as the school's stage logos
# Tracking per word, 1/1000 em, fitted to the imagotype: «International» 0, «Paradise» +7.
TRACKING = (0, 7)
# Icon: the stacked wordmark's width as a share of the square. The maskable icon keeps
# the whole wordmark inside the central circle of radius 0.4 (the W3C safe zone).
ICON_WIDTH = 0.74
MASKABLE_WIDTH = 0.64
ICON_RADIUS = 2 / 64  # the 2 px radius token on a 64 px icon, as the earlier icon
SAFE_RADIUS = 0.4


@dataclass
class Line:
    path: str  # SVG path data, y down, baseline at 0, origin at the ink's left edge
    x_min: float
    x_max: float
    top: float  # highest ink above the baseline (negative: SVG y grows downwards)
    bottom: float


def load(path: Path) -> tuple[TTFont, bytes]:
    font = TTFont(path)
    plain = TTFont(path)
    plain.flavor = None
    buf = io.BytesIO()
    plain.save(buf)
    return font, buf.getvalue()


def set_line(font_file: Path, text: str, tracking: float = 0) -> Line:
    """Shape `text` with HarfBuzz (kerning on) and return its outline, y down."""
    font, data = load(font_file)
    upm = font["head"].unitsPerEm
    scale = 1000 / upm
    hb_font = hb.Font(hb.Face(data))
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(hb_font, buf, {"kern": True, "liga": True})
    glyphs = font.getGlyphSet()
    order = font.getGlyphOrder()
    placed = []
    x = 0.0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        placed.append((order[info.codepoint], x + pos.x_offset, pos.y_offset))
        x += pos.x_advance + tracking * upm / 1000
    bounds = BoundsPen(glyphs)
    for name, gx, gy in placed:
        glyphs[name].draw(TransformPen(bounds, (scale, 0, 0, scale, gx * scale, gy * scale)))
    x_min, y_min, x_max, y_max = bounds.bounds
    pen = SVGPathPen(glyphs, ntos=number(0))
    for name, gx, gy in placed:
        # Flip y (SVG grows down) and move the ink's left edge to x = 0.
        matrix = (scale, 0, 0, -scale, gx * scale - x_min, -gy * scale)
        glyphs[name].draw(TransformPen(pen, matrix))
    return Line(pen.getCommands(), 0, x_max - x_min, -y_max, -y_min)


def translate(path: str, dx: float, dy: float) -> str:
    """Move a path by re-drawing it through a pen (integer font units)."""
    rec = RecordingPen()
    parse_path(path, rec)
    out = SVGPathPen(None, ntos=number(0))
    rec.replay(TransformPen(out, (1, 0, 0, 1, dx, dy)))
    return out.getCommands()


def number(decimals: int):
    """Shortest text for a coordinate at this precision («12.5», «12», never «12.50»)."""
    if decimals == 0:
        return lambda v: str(round(v))
    return lambda v: f"{v:.{decimals}f}".rstrip("0").rstrip(".")


def scale_path(path: str, s: float, dx: float, dy: float, decimals: int = 2) -> str:
    """Scale a path by `s`, then move it by (dx, dy)."""
    rec = RecordingPen()
    parse_path(path, rec)
    out = SVGPathPen(None, ntos=number(decimals))
    rec.replay(TransformPen(out, (s, 0, 0, s, dx, dy)))
    return out.getCommands()


@dataclass
class Art:
    paths: list[str]
    width: int
    height: int
    cap_top: float = 0  # y of the first line's cap height
    baseline: float = 0  # y of the last line's baseline


def horizontal(first: Line, second: Line, gap: float) -> Art:
    """«Familias Paradise» on one baseline, `gap` between the two words' ink."""
    top = min(first.top, second.top)
    p1 = translate(first.path, 0, -top)
    p2 = translate(second.path, first.x_max + gap, -top)
    width = math.ceil(first.x_max + gap + second.x_max)
    height = math.ceil(max(first.bottom, second.bottom) - top)
    return Art([p1, p2], width, height)


def stacked(first: Line, second: Line) -> Art:
    """«Familias» over «Paradise», left edges of the ink aligned, as the stage logos."""
    top = first.top
    p1 = translate(first.path, 0, -top)
    p2 = translate(second.path, 0, LEADING - top)
    width = math.ceil(max(first.x_max, second.x_max))
    height = math.ceil(LEADING + second.bottom - top)
    return Art([p1, p2], width, height, cap_top=-top - CAP, baseline=LEADING - top)


def svg_file(art: Art, ink: str, title: str) -> str:
    paths = "".join(f'<path d="{d}"/>' for d in art.paths)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {art.width} {art.height}" '
        f'role="img" aria-labelledby="t"><title id="t">{title}</title>'
        f'<g fill="{ink}">{paths}</g></svg>\n'
    )


def icon_file(art: Art, ground: str, ink: str, title: str, *, maskable: bool, size: int = 512) -> str:
    share = MASKABLE_WIDTH if maskable else ICON_WIDTH
    s = size * share / art.width
    w, h = art.width * s, art.height * s
    # The safe zone: every corner of the wordmark's box inside the central circle.
    half_diag = math.hypot(w / 2, h / 2)
    if maskable:
        assert half_diag <= SAFE_RADIUS * size, f"maskable wordmark leaves the safe zone ({half_diag:.1f})"
    dx, dy = (size - w) / 2, (size - h) / 2
    paths = "".join(f'<path d="{scale_path(d, s, dx, dy)}"/>' for d in art.paths)
    radius = 0 if maskable else round(size * ICON_RADIUS)
    rect = f'<rect width="{size}" height="{size}"' + (f' rx="{radius}"' if radius else "") + f' fill="{ground}"/>'
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" role="img" '
        f'aria-labelledby="t"><title id="t">{title}</title>{rect}<g fill="{ink}">{paths}</g></svg>\n'
    )


def imagotype_paths(path: Path) -> list[str]:
    """The official imagotype's path data, verbatim."""
    return re.findall(r' d="([^"]+)"', path.read_text())


def ink_bounds(paths: list[str]) -> tuple[float, float, float, float]:
    pen = BoundsPen(None)
    for d in paths:
        parse_path(d, pen)
    return pen.bounds


def with_imagotype(st: Art, imagotype: list[str], mark_ink: str, word_ink: str, title: str) -> str:
    """The official imagotype, a hairline, then the stacked wordmark («beside»).

    The imagotype is not redrawn or recoloured: its path data and fill are copied from the
    official file for the surface (night on cream, white on night). The wordmark is scaled
    so «Familias» starts at the cap height of the imagotype's «Paradise» and «Paradise»
    sits on the baseline of «International»; the gap on each side of the hairline is the
    wordmark's cap height (its clear space), the hairline the weight of «International».
    """
    k = (IMAGOTYPE["international_baseline"] - IMAGOTYPE["paradise_cap_top"]) / (st.baseline - st.cap_top)
    gap = CAP * k
    x0, y0, x1, y1 = ink_bounds(imagotype)
    rule_x = x1 + gap
    rule = (
        f'<rect x="{rule_x:.0f}" y="{IMAGOTYPE["paradise_cap_top"]}" width="{IMAGOTYPE["stem"]}" '
        f'height="{IMAGOTYPE["college_baseline"] - IMAGOTYPE["paradise_cap_top"]}"/>'
    )
    wx = rule_x + IMAGOTYPE["stem"] + gap
    wy = IMAGOTYPE["paradise_cap_top"] - st.cap_top * k
    words = "".join(f'<path d="{scale_path(d, k, wx, wy, decimals=0)}"/>' for d in st.paths)
    right = wx + st.width * k
    official = "".join(f'<path d="{d}"/>' for d in imagotype)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{math.floor(x0)} {math.floor(y0)} '
        f'{math.ceil(right) - math.floor(x0)} {math.ceil(y1) - math.floor(y0)}" '
        f'role="img" aria-labelledby="t"><title id="t">{title} · Paradise International College</title>'
        f'<g fill="{mark_ink}">{official}</g><g fill="{word_ink}">{rule}{words}</g></svg>\n'
    )


def ts_module(name: str, art: Art, what: str) -> str:
    """One variant per module, so a page that draws only the stacked form ships only it."""
    paths = ",\n    ".join(f'"{d}"' for d in art.paths)
    return (
        "// Generated by scripts/brand/wordmark.py from the font files. Do not edit by hand.\n"
        f"// {what} in outlines: font units of a 1000-unit em, y down, cap height 700.\n"
        f"export const {name} = {{\n  width: {art.width},\n  height: {art.height},\n"
        f"  paths: [\n    {paths},\n  ],\n}} as const;\n"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--font-dir", type=Path, default=ROOT / "scripts/brand/fonts")
    parser.add_argument("--faces", nargs=2, default=["Montserrat-Regular.otf", "Montserrat-Bold.otf"])
    parser.add_argument("--tracking", nargs=2, type=float, default=TRACKING)
    args = parser.parse_args()
    first_file, second_file = (args.font_dir / f for f in args.faces)

    build("familias", "Familias", first_file, second_file, args.tracking)
    build("staff", "Staff", first_file, second_file, args.tracking)


def build(slug: str, word: str, first_file: Path, second_file: Path, tracking) -> None:
    """One product's whole set: «{word}» over, or beside, «Paradise»."""
    title = f"{word} Paradise"
    first = set_line(first_file, word, tracking[0])
    second = set_line(second_file, "Paradise", tracking[1])
    # Word space of the lighter face, measured between the inks: the side bearings of the
    # first word's last letter and of «P», plus the space glyph.
    font, _ = load(first_file)
    space = font["hmtx"]["space"][0] * 1000 / font["head"].unitsPerEm
    gs = font.getGlyphSet()
    last = word[-1]
    bounds = BoundsPen(gs)
    gs[last].draw(bounds)
    rsb = font["hmtx"][last][0] - bounds.bounds[2]
    font2, _ = load(second_file)
    p_lsb = font2["hmtx"]["P"][1]
    h = horizontal(first, second, space + rsb + p_lsb)
    st = stacked(first, second)

    out = BRAND / slug
    out.mkdir(parents=True, exist_ok=True)
    for surface, ink, ground in (("crema", NIGHT, CREAM), ("noche", CREAM, NIGHT)):
        (out / f"{slug}-horizontal-{surface}.svg").write_text(svg_file(h, ink, title))
        (out / f"{slug}-apilado-{surface}.svg").write_text(svg_file(st, ink, title))
        icon = icon_file(st, ground, ink, title, maskable=False)
        (out / f"{slug}-icono-{surface}.svg").write_text(icon)
    prefix = "" if slug == "familias" else f"{slug}-"
    (PUBLIC / f"{prefix}icon.svg").write_text(icon_file(st, NIGHT, CREAM, title, maskable=False))
    (PUBLIC / f"{prefix}icon-maskable.svg").write_text(icon_file(st, NIGHT, CREAM, title, maskable=True))
    # On night the official white imagotype, unchanged; the wordmark and hairline beside it
    # are white too (cream next to the mark's white reads as a second, warmer colour).
    for surface, source, mark_ink, word_ink in (
        ("crema", IMAGOTYPE_FILE, NIGHT, NIGHT),
        ("noche", IMAGOTYPE_WHITE_FILE, WHITE, LOCKUP_NIGHT_WORDS),
    ):
        lockup = with_imagotype(st, imagotype_paths(source), mark_ink, word_ink, title)
        (out / f"{slug}-con-imagotipo-{surface}.svg").write_text(lockup)
    if slug == "staff":
        (TS_DIR / "wordmark-staff.ts").write_text(ts_module("WORDMARK_STAFF", st, "«Staff» over «Paradise»"))
    else:
        (TS_DIR / "wordmark-stacked.ts").write_text(
            ts_module("WORDMARK_STACKED", st, "«Familias» over «Paradise»")
        )
        (TS_DIR / "wordmark-horizontal.ts").write_text(
            ts_module("WORDMARK_HORIZONTAL", h, "«Familias Paradise» on one line")
        )
    print(f"{slug}: horizontal {h.width}×{h.height}, stacked {st.width}×{st.height} (font units)")


if __name__ == "__main__":
    main()
