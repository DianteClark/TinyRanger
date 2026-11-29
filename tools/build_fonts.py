#!/usr/bin/env python3
"""Turn the pack's font sheets into outlined BMFont (XML) bitmap fonts for Phaser.

pixel: assets-src/wood/HUD/fonts.png  (8x9 cells, rows below)  -> proportional, 1px dark outline
num:   assets-src/wood/HUD/numbers.png ("/0123456789", 8x8)    -> HUD counters, 1px dark outline
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/assets/fonts"
OUTLINE = (20, 16, 30, 255)


def outline(glyph: Image.Image) -> Image.Image:
    w, h = glyph.size
    out = Image.new("RGBA", (w + 2, h + 2), (0, 0, 0, 0))
    a = glyph.getchannel("A")
    sil = Image.new("RGBA", glyph.size, OUTLINE)
    for dx in (0, 1, 2):
        for dy in (0, 1, 2):
            if dx == 1 and dy == 1:
                continue
            out.paste(sil, (dx, dy), a)
    out.alpha_composite(glyph, (1, 1))
    return out


# extra glyphs the sheet lacks, drawn in the same blocky style (x = white pixel), 9 rows tall
EXTRA = {
    "+": ["", "", "", " x ", "xxx", " x ", "", "", ""],
    "%": ["", "x  x", "x x ", "  x ", " x  ", " x x", "x  x", "", ""],
    ".": ["", "", "", "", "", "", "x", "", ""],
    ",": ["", "", "", "", "", "", "x", "x", ""],
    ":": ["", "", "x", "", "", "", "x", "", ""],
    "'": ["", "x", "x", "", "", "", "", "", ""],
    "(": ["", " x", "x ", "x ", "x ", "x ", " x", "", ""],
    ")": ["", "x ", " x", " x", " x", " x", "x ", "", ""],
    "=": ["", "", "", "xxx", "", "xxx", "", "", ""],
    "*": ["", "", "x x", " x ", "x x", "", "", "", ""],
    "&": ["", " x  ", "x x ", " x  ", "x x x", "x  x ", " xx x", "", ""],
    "#": ["", " x x", "xxxx", " x x", "xxxx", " x x", "", "", ""],
}


def extra_glyph(rows, ch):
    w = max(len(r) for r in rows)
    img = Image.new("RGBA", (w, ch), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == "x":
                img.putpixel((x, y), (255, 255, 255, 255))
    return img


def build(name, sheet_path, rows, cw, ch, space_w, mono=False, extra=False):
    sheet = Image.open(sheet_path).convert("RGBA")
    glyphs = []
    if extra:
        for c, pat in EXTRA.items():
            glyphs.append((c, outline(extra_glyph(pat, ch))))
    for r, chars in enumerate(rows):
        for i, c in enumerate(chars):
            cell = sheet.crop((i * cw, r * ch, (i + 1) * cw, (r + 1) * ch))
            bbox = cell.getchannel("A").getbbox()
            if mono or not bbox:
                x0, x1 = 0, cw
            else:
                x0, x1 = bbox[0], bbox[2]
            glyphs.append((c, outline(cell.crop((x0, 0, x1, ch)))))
    gh = ch + 2
    W = sum(g.width + 1 for _, g in glyphs)
    img = Image.new("RGBA", (W, gh), (0, 0, 0, 0))
    lines = [f'<?xml version="1.0"?><font><info face="{name}" size="{ch}"/>',
             f'<common lineHeight="{gh + 1}" base="{ch}" scaleW="{W}" scaleH="{gh}" pages="1"/>',
             f'<pages><page id="0" file="{name}.png"/></pages><chars count="{len(glyphs) + 1}">']
    x = 0
    for c, g in glyphs:
        img.paste(g, (x, 0))
        lines.append(f'<char id="{ord(c)}" x="{x}" y="0" width="{g.width}" height="{gh}" '
                     f'xoffset="0" yoffset="0" xadvance="{g.width - 1}" page="0"/>')
        x += g.width + 1
    lines.append(f'<char id="32" x="0" y="0" width="0" height="0" xoffset="0" yoffset="0" xadvance="{space_w}" page="0"/>')
    lines.append("</chars></font>")
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / f"{name}.png")
    (OUT / f"{name}.xml").write_text("\n".join(lines))
    print(name, len(glyphs), "glyphs", img.size)


build("pixel", ROOT / "assets-src/wood/HUD/fonts.png",
      ["0123456789-^v<>/!?", "ABCDEFGHIJKLMNO", "PQRSTUVWXYZ", "abcdefghijklmno", "pqrstuvwxyz"], 8, 9, 4, extra=True)
build("num", ROOT / "assets-src/wood/HUD/numbers.png", ["/0123456789"], 8, 8, 4)
