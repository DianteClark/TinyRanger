#!/usr/bin/env python3
"""Trace each Tiny House room's floor edge from the art and store per-column walkable spans in hub.json.
For every column: from the top skip the background, then the wall band; the next background-coloured
pixel is the floor outline. From the bottom skip background, then the front rim, then the outline."""
import json
from PIL import Image, ImageDraw
P = 'public/assets/hub/hub.json'
m = json.load(open(P))
sheets = []
for i, r in enumerate(m['rooms']):
    im = Image.open(f'public/assets/hub/room{i+1}.png').convert('RGB')
    W, H = im.size
    D = im.getpixel((W // 2, 0))  # the room's dark border colour (also the floor outline)
    spans = []
    raw = {}
    for x in range(W):
        col = [im.getpixel((x, y)) for y in range(H)]
        isbg = lambda c: c == D or c == (0, 0, 0)
        y = 0
        while y < H and isbg(col[y]): y += 1
        wall0 = y
        while y < H and not isbg(col[y]): y += 1
        top = y  # outline row
        yb = H - 1
        while yb > 0 and isbg(col[yb]): yb -= 1
        while yb > 0 and not isbg(col[yb]): yb -= 1
        bot = yb
        raw[x] = (top + 1, bot - 1) if (wall0 < H and bot - top > 6 and top > wall0 + 2) else None
    # the floor edge is a smooth curve: drop columns that disagree with their neighbours (hanging lamps,
    # decals) and fill them from the nearest good columns
    import statistics
    good = {}
    for x, v in raw.items():
        if not v: continue
        nb = [raw[k] for k in range(x - 8, x + 9) if k != x and raw.get(k)]
        if len(nb) < 6: continue
        mt = statistics.median(t for t, _ in nb); mb = statistics.median(b for _, b in nb)
        if abs(v[0] - mt) <= 3 and abs(v[1] - mb) <= 3: good[x] = v
    xs = sorted(good)
    for x in range(xs[0], xs[-1] + 1):
        if x in good: spans.append([x, *good[x]]); continue
        a = max(k for k in xs if k < x); b = min(k for k in xs if k > x); t = (x - a) / (b - a)
        spans.append([x, round(good[a][0] + (good[b][0] - good[a][0]) * t), round(good[a][1] + (good[b][1] - good[a][1]) * t)])
    r['walk'] = spans
    # preview
    pv = im.copy(); d = ImageDraw.Draw(pv)
    for x, t, b in spans: d.point((x, t), fill=(255, 0, 255)); d.point((x, b), fill=(0, 255, 0))
    sheets.append(pv.resize((W * 2, H * 2), Image.NEAREST))
json.dump(m, open(P, 'w'), separators=(',', ':'))
out = Image.new('RGB', (sum(s.width for s in sheets), max(s.height for s in sheets)))
x = 0
for s in sheets: out.paste(s, (x, 0)); x += s.width
out.save('/home/claude/out/walk.png')
print([len(r['walk']) for r in m['rooms']])
