#!/usr/bin/env python3
"""Extract decoration sprites from each biome tileset's decor/decal regions.

Reads src/map/biomes.json, finds connected sprites (8-connected alpha) fully inside the
regions, drops tiny specks and sprites that are fully-opaque tiles (terrain pieces), and
sorts them into size classes. Writes src/map/decor.json.
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "src/map/biomes.json").read_text())


def comps(im, rect):
    c0, r0, c1, r1 = rect
    x0, y0, x1, y1 = c0 * 16, r0 * 16, (c1 + 1) * 16, (r1 + 1) * 16
    W, H = im.size
    x1, y1 = min(x1, W), min(y1, H)
    a = im.getchannel("A").load()
    seen, out = set(), []
    for y in range(y0, y1):
        for x in range(x0, x1):
            if a[x, y] < 128 or (x, y) in seen:
                continue
            st = [(x, y)]; seen.add((x, y)); bx0 = bx1 = x; by0 = by1 = y; n = 0; inside = True
            while st:
                cx, cy = st.pop(); n += 1
                bx0, bx1, by0, by1 = min(bx0, cx), max(bx1, cx), min(by0, cy), max(by1, cy)
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        nx, ny = cx + dx, cy + dy
                        if not (0 <= nx < W and 0 <= ny < H) or a[nx, ny] < 128 or (nx, ny) in seen:
                            continue
                        if not (x0 <= nx < x1 and y0 <= ny < y1):
                            inside = False
                            continue
                        seen.add((nx, ny)); st.append((nx, ny))
            w, h = bx1 - bx0 + 1, by1 - by0 + 1
            if inside and n >= 14 and w >= 4 and h >= 3:
                # skip solid square tiles (terrain pieces with backgrounds)
                if n >= w * h * 0.97 and w % 16 == 0 and h % 16 == 0:
                    continue
                out.append([bx0, by0, w, h])
    return out


result = {}
for key, b in CFG.items():
    if key.startswith("_"):
        continue
    im = Image.open(ROOT / "public/assets/tilesets" / b["file"]).convert("RGBA")
    big, mid, small, decals = [], [], [], []
    for rect in b.get("decor", []):
        for c in comps(im, rect):
            w, h = c[2], c[3]
            if w > 32 or h > 32:
                if w <= 48 and h <= 64:
                    big.append(c)
            elif w > 16 or h > 16:
                mid.append(c)
            else:
                small.append(c)
    for rect in b.get("decals", []):
        for c in comps(im, rect):
            if c[2] <= 32 and c[3] <= 16:
                decals.append(c)
    result[key] = {"wallBig": big, "wallMid": mid, "wallSmall": small, "floor": decals}
    print(f"{key:18} big={len(big):2} mid={len(mid):2} small={len(small):2} decals={len(decals):2}")

(ROOT / "src/map/decor.json").write_text(json.dumps(result))
