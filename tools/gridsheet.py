#!/usr/bin/env python3
"""Render a tileset with a labeled 16px grid. usage: gridsheet.py <png> <out> [scale] [x0 y0 x1 y1]"""
import sys
from PIL import Image, ImageDraw

src, out = sys.argv[1], sys.argv[2]
s = int(sys.argv[3]) if len(sys.argv) > 3 else 2
im = Image.open(src).convert("RGBA")
if len(sys.argv) > 7:
    x0, y0, x1, y1 = map(int, sys.argv[4:8])
    im = im.crop((x0, y0, x1, y1))
else:
    x0 = y0 = 0
bg = Image.new("RGBA", im.size, (255, 0, 255, 255))
bg.alpha_composite(im)
b = bg.resize((im.width * s, im.height * s), Image.NEAREST)
d = ImageDraw.Draw(b)
for x in range(0, im.width, 16):
    d.line([(x * s, 0), (x * s, b.height)], fill=(255, 255, 255, 70))
for y in range(0, im.height, 16):
    d.line([(0, y * s), (b.width, y * s)], fill=(255, 255, 255, 70))
for x in range(0, im.width, 16):
    for y in range(0, im.height, 16):
        d.text((x * s + 1, y * s + 1), f"{(x + x0) // 16},{(y + y0) // 16}", fill=(255, 255, 255, 255))
b.save(out)
