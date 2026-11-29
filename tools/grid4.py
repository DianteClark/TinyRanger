#!/usr/bin/env python3
"""Tile screenshots 2 per row at half size. usage: grid4.py out.png a.png b.png ..."""
import sys
from PIL import Image, ImageDraw
out, fs = sys.argv[1], sys.argv[2:]
ims = [Image.open(f).convert('RGB') for f in fs]
w = max(i.width for i in ims) // 2; h = max(i.height for i in ims) // 2
s = Image.new('RGB', (w * 2 + 6, (h + 14) * ((len(ims) + 1) // 2)), (255, 255, 255))
d = ImageDraw.Draw(s)
for k, im in enumerate(ims):
    x, y = (k % 2) * (w + 6), (k // 2) * (h + 14)
    s.paste(im.resize((w, int(im.height * w / im.width))), (x, y + 14))
    d.text((x + 2, y + 1), fs[k].split('/')[-1], fill=(0, 0, 0))
s.save(out)
