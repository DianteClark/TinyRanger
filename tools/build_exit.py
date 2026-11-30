#!/usr/bin/env python3
"""Room exit sprite: the Tiny House ladder hole (cut from room3.png), rim recoloured to neutral stone."""
from PIL import Image
src = Image.open('public/assets/hub/room3.png').convert('RGBA').crop((84, 84, 140, 128))
sp = src.load(); W, H = src.size
cx, cy, rx, ry = 28.0, 28.0, 24.2, 14.4      # outer outline of the hole in the crop
def brown(c): return c[0] > c[2] + 25 and c[0] > c[1] + 12
inside = lambda x, y: ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1
lad = {(x, y) for y in range(H) for x in range(W) if brown(sp[x, y]) and 14 <= x <= 42}
keep = set(lad)
for (x, y) in list(lad):
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            if 0 <= x + dx < W and 0 <= y + dy < H and sum(sp[x + dx, y + dy][:3]) < 140: keep.add((x + dx, y + dy))
out = Image.new('RGBA', (W, H), (0, 0, 0, 0)); op = out.load()
for y in range(H):
    for x in range(W):
        c = sp[x, y]
        if (x, y) in keep: op[x, y] = c
        elif inside(x, y):
            r, g, b, a = c
            if b > r + 20 and b > 120:            # light-blue rim -> stone grey (keep its shading)
                l = (r * 3 + g * 6 + b) / 10
                op[x, y] = (int(l * 0.78), int(l * 0.74), int(l * 0.84), 255)
            else: op[x, y] = c
bb = out.getbbox(); out = out.crop(bb)
out.save('public/assets/ui/exit_hole.png')
out.resize((out.width * 8, out.height * 8), Image.NEAREST).save('/tmp/qa/exit_preview.png')
print('ok', out.size, bb)
