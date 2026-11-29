#!/usr/bin/env python3
"""Build the Tiny House hub floors from tiny_house_tileset.png.

The sheet draws each round room's walls + a rim of floor tiles, leaving the middle empty
for tiling. We find the enclosed empty area, fill it with a real floor tile from that room
(16px grid), and composite the ladder hole back on top. Furniture rects go to hub.json.
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src/tiny_house/tiny_house_tileset.png"
OUT = ROOT / "public/assets/hub"

# hand-picked floor tiles where auto-pick grabs a rug / a checker needs two tiles (local px)
TILE_OVERRIDE = {1: (48, 128)}
CHECKER = {2: ((32, 80), (48, 112))}  # (odd-parity tile, even-parity tile)

ROOMS = [(16, 16, 256, 224), (16, 272, 288, 256), (48, 544, 224, 192), (48, 752, 224, 192), (32, 960, 256, 224)]


def components(im, region, min_px=12):
    x0, y0, w, h = region
    a = im.getchannel("A").load()
    seen, comps = set(), []
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            if a[x, y] and (x, y) not in seen:
                st = [(x, y)]; seen.add((x, y)); bx0 = bx1 = x; by0 = by1 = y; n = 0
                while st:
                    cx, cy = st.pop(); n += 1
                    bx0, bx1, by0, by1 = min(bx0, cx), max(bx1, cx), min(by0, cy), max(by1, cy)
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if x0 <= nx < x0 + w and y0 <= ny < y0 + h and a[nx, ny] and (nx, ny) not in seen:
                            seen.add((nx, ny)); st.append((nx, ny))
                if n >= min_px:
                    comps.append((bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1))
    return comps


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(SRC).convert("RGBA")
    meta = {"rooms": []}
    for i, (rx, ry, rw, rh) in enumerate(ROOMS):
        room = sheet.crop((rx, ry, rx + rw, ry + rh))
        a = room.getchannel("A").load()
        # exterior = transparent pixels reachable from the crop border
        ext = set()
        st = [(x, y) for x in range(rw) for y in (0, rh - 1)] + [(x, y) for y in range(rh) for x in (0, rw - 1)]
        st = [p for p in st if a[p] == 0]
        ext.update(st)
        while st:
            x, y = st.pop()
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < rw and 0 <= ny < rh and a[nx, ny] == 0 and (nx, ny) not in ext:
                    ext.add((nx, ny)); st.append((nx, ny))
        interior = {(x, y) for x in range(rw) for y in range(rh) if a[x, y] == 0 and (x, y) not in ext}
        # pick a fully opaque grid cell touching the interior, closest to the room center
        cells = []
        for gy in range(0, rh - 15, 16):
            for gx in range(0, rw - 15, 16):
                if all(a[gx + i2, gy + j2] for i2 in range(16) for j2 in range(16)):
                    touches = any((gx + d, gy + 8) in interior or (gx + 8, gy + d) in interior for d in (-1, 16))
                    if touches:
                        cells.append(((0 if gy + 8 > rh * 0.45 else 1000) + abs(gx + 8 - rw / 2) + abs(gy + 8 - rh / 2) * 0.5, gx, gy))
        cells.sort()
        _, tx, ty = cells[0]
        if i in TILE_OVERRIDE:
            tx, ty = TILE_OVERRIDE[i]
        filled = room.copy()
        fp = filled.load()
        if i in CHECKER:
            (ox, oy), (ex, ey) = CHECKER[i]
            odd = room.crop((ox, oy, ox + 16, oy + 16)).load(); even = room.crop((ex, ey, ex + 16, ey + 16)).load()
            for (x, y) in interior:
                fp[x, y] = (odd if ((x // 16) + (y // 16)) % 2 else even)[x % 16, y % 16]
        else:
            tp = room.crop((tx, ty, tx + 16, ty + 16)).load()
            for (x, y) in interior:
                fp[x, y] = tp[x % 16, y % 16]
        # the ladder hole (and floor decals) are separate pieces inside the room: draw them back
        pieces = [c for c in components(sheet, (rx, ry, rw, rh)) if c[2] < rw - 20]
        for (px, py, pw, ph) in pieces:
            piece = sheet.crop((px, py, px + pw, py + ph))
            filled.alpha_composite(piece, (px - rx, py - ry))
        filled.save(OUT / f"room{i + 1}.png")
        ladder = max(pieces, key=lambda c: c[2] * c[3]) if pieces else None
        # furniture: pieces to the right of the room, within its vertical band
        furn = [c for c in components(sheet, (288, ry, 480 - 288, min(rh + 40, sheet.height - ry))) if c[1] < ry + rh]
        xs = [p[0] for p in interior]; ys = [p[1] for p in interior]
        floor = [min(xs), min(ys), max(xs), max(ys)] if interior else [0, 0, rw, rh]
        meta["rooms"].append({"w": rw, "h": rh, "tile": [tx, ty], "floor": floor,
                              "ladder": [ladder[0] - rx + ladder[2] / 2, ladder[1] - ry + ladder[3] / 2] if ladder else None,
                              "furniture": furn})
        print(f"room{i + 1}: tile at {tx},{ty}; {len(pieces)} inner pieces; {len(furn)} furniture")
    (OUT / "hub.json").write_text(json.dumps(meta, indent=1))
    sheet.save(OUT / "house_sheet.png")


build()
