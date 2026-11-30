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
    "_": ["", "", "", "", "", "", "", "xxxx", ""],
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


def build_boldpixels(name="pixel", space_w=4):
    """BoldPixels by YukiPixels (CC BY-SA 4.0): per-glyph 16-row bitmaps, bit 0 = leftmost column.
    Rows 2..14 hold every ASCII glyph (i/j dots at row 2, descenders down to row 14)."""
    import json
    data = json.loads((ROOT / "tools/data/BoldPixelsData.JSON").read_text())
    R0, R1 = 2, 15
    glyphs = []
    for code in list(range(33, 127)) + [0x2014, 0x2022, 0xE9]:
        rows = data.get(str(code))
        if not rows:
            continue
        bits = [b for r in rows for b in range(16) if r >> b & 1]
        if not bits:
            continue
        lo, hi = min(bits), max(bits)
        g = Image.new("RGBA", (hi - lo + 1, R1 - R0), (0, 0, 0, 0))
        for y in range(R0, R1):
            for b in range(lo, hi + 1):
                if rows[y] >> b & 1:
                    g.putpixel((b - lo, y - R0), (255, 255, 255, 255))
        glyphs.append((chr(code), outline(g)))
    gh = R1 - R0 + 2
    W = sum(g.width + 1 for _, g in glyphs)
    img = Image.new("RGBA", (W, gh), (0, 0, 0, 0))
    lines = [f'<?xml version="1.0"?><font><info face="{name}" size="{gh - 2}"/>',
             f'<common lineHeight="{gh - 1}" base="{12 - R0}" scaleW="{W}" scaleH="{gh}" pages="1"/>',
             f'<pages><page id="0" file="{name}.png"/></pages><chars count="{len(glyphs) + 1}">']
    x = 0
    for c, g in glyphs:
        img.paste(g, (x, 0))
        lines.append(f'<char id="{ord(c)}" x="{x}" y="0" width="{g.width}" height="{gh}" '
                     f'xoffset="0" yoffset="0" xadvance="{g.width - 1}" page="0"/>')
        x += g.width + 1
    lines.append(f'<char id="32" x="0" y="0" width="0" height="0" xoffset="0" yoffset="0" xadvance="{space_w}" page="0"/>')
    lines.append("</chars></font>")
    img.save(OUT / f"{name}.png")
    (OUT / f"{name}.xml").write_text("\n".join(lines))
    print(name, "(BoldPixels)", len(glyphs), "glyphs", img.size)


build_boldpixels()
build("num", ROOT / "assets-src/wood/HUD/numbers.png", ["/0123456789"], 8, 8, 4)


# ---- pre-rendered UI images (used before fonts load: loading screen, rotate overlay) ----
def render_text(text, tint=(255, 255, 255), scale=1):
    sheet = Image.open(OUT / "pixel.png").convert("RGBA")
    import xml.etree.ElementTree as ET
    chars = {int(c.get("id")): c for c in ET.parse(OUT / "pixel.xml").getroot().iter("char")}
    w = sum(int(chars[ord(ch)].get("xadvance")) for ch in text if ord(ch) in chars) + 2
    img = Image.new("RGBA", (w, int(chars[65].get("height"))), (0, 0, 0, 0))
    x = 0
    for ch in text:
        c = chars.get(ord(ch))
        if c is None:
            continue
        cw, chh = int(c.get("width")), int(c.get("height"))
        if cw:
            g = sheet.crop((int(c.get("x")), 0, int(c.get("x")) + cw, chh))
            px = g.load()
            for yy in range(chh):
                for xx in range(cw):
                    r, gg, b, a = px[xx, yy]
                    if a and r > 200 and gg > 200 and b > 200:
                        px[xx, yy] = (*tint, a)
            img.alpha_composite(g, (x, 0))
        x += int(c.get("xadvance"))
    return img.resize((img.width * scale, img.height * scale), Image.NEAREST) if scale > 1 else img


UI = ROOT / "public/assets/ui"
UI.mkdir(parents=True, exist_ok=True)
render_text("TINY RANGER", (255, 225, 77)).save(UI / "logo.png")
# rotate overlay: phone icon + text, 4x for crisp CSS display
phone = Image.new("RGBA", (56, 34), (0, 0, 0, 0))
from PIL import ImageDraw
d = ImageDraw.Draw(phone)
d.rounded_rectangle([4, 8, 51, 33], radius=4, fill=(20, 16, 30, 255), outline=(232, 232, 240, 255), width=2)
d.rectangle([9, 12, 46, 29], fill=(81, 136, 34, 255))   # grass-green screen
d.rectangle([9, 24, 46, 29], fill=(88, 49, 38, 255))    # dirt floor
d.rectangle([48, 18, 49, 23], fill=(232, 232, 240, 255))  # button
ranger = Image.open(ROOT / "assets-src/wood/Players/Blu/idle_1.png").convert("RGBA").crop((8, 10, 24, 32))
phone.alpha_composite(ranger.resize((11, 15), Image.NEAREST), (22, 13))
# curved rotate arrow above the phone
for i, (ax, ay) in enumerate([(18, 5), (21, 3), (25, 2), (29, 2), (33, 3), (36, 5)]):
    d.rectangle([ax, ay, ax + 1, ay + 1], fill=(255, 225, 77, 255))
d.polygon([(36, 2), (40, 6), (35, 8)], fill=(255, 225, 77, 255))
t1 = render_text("Rotate your phone"); t2 = render_text("to landscape", (255, 225, 77))
W = max(t1.width, t2.width, phone.width) + 4
LH = t1.height
rot = Image.new("RGBA", (W, 34 + 4 + LH * 2 + 1), (0, 0, 0, 0))
rot.alpha_composite(phone, ((W - phone.width) // 2, 0))
rot.alpha_composite(t1, ((W - t1.width) // 2, 38))
rot.alpha_composite(t2, ((W - t2.width) // 2, 38 + LH + 1))
rot.resize((rot.width * 4, rot.height * 4), Image.NEAREST).save(UI / "rotate.png")
print("ui images", (UI / "logo.png").exists(), (UI / "rotate.png").exists())
