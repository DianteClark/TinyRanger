#!/usr/bin/env python3
"""Contact sheet of PNGs under a folder (for reviewing art). usage: contact.py <dir> <out.png> [scale] [cols]"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

src, out = Path(sys.argv[1]), sys.argv[2]
scale = int(sys.argv[3]) if len(sys.argv) > 3 else 3
cols = int(sys.argv[4]) if len(sys.argv) > 4 else 10
files = sorted(p for p in src.rglob("*.png") if "tileset" not in p.name.lower())
cell = 0
ims = []
for f in files:
    im = Image.open(f).convert("RGBA")
    ims.append((f, im))
    cell = max(cell, im.width, im.height)
cell = min(cell, 64) * scale
lab = 22
rows = (len(ims) + cols - 1) // cols
sheet = Image.new("RGBA", (cols * (cell + 4), rows * (cell + lab + 4)), (40, 36, 56, 255))
d = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(ims):
    x, y = (i % cols) * (cell + 4), (i // cols) * (cell + lab + 4)
    s = min(scale, cell // max(im.width, im.height)) or 1
    r = im.resize((im.width * s, im.height * s), Image.NEAREST)
    sheet.alpha_composite(r, (x + (cell - r.width) // 2, y + (cell - r.height) // 2))
    name = str(f.relative_to(src).with_suffix(""))
    d.text((x + 1, y + cell + 1), name[-22:], fill=(255, 255, 255, 255))
    d.text((x + 1, y + cell + 11), f"{im.width}x{im.height}", fill=(170, 170, 170, 255))
sheet.save(out)
print(len(ims), "images")
