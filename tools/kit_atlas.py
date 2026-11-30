#!/usr/bin/env python3
"""Reference atlas of the whole Tiny Rangers kit.

One labelled sheet per pack (every PNG, grouped by folder, animation frames in order), scaled up with
nearest-neighbour so pixels stay crisp, plus a combined overview of every pack.
usage: kit_atlas.py <assets dir> <out dir> [pack scale] [overview scale]
"""
import os, re, sys, glob
from PIL import Image, ImageDraw, ImageFont

SRC, OUT = sys.argv[1], sys.argv[2]
SCALE = int(sys.argv[3]) if len(sys.argv) > 3 else 4
OVER = int(sys.argv[4]) if len(sys.argv) > 4 else 2
os.makedirs(OUT, exist_ok=True)
ROW_W = 1024          # sheet width in source pixels
GAP, PAD = 3, 8
BG, TILE_A, TILE_B = (24, 20, 32), (44, 38, 56), (52, 46, 66)
FONT_PATHS = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']


def font(px):
    for f in FONT_PATHS:
        if os.path.exists(f): return ImageFont.truetype(f, px)
    return ImageFont.load_default()


def natural(s):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', s)]


def checker(w, h, s):
    """Dark checkerboard so transparent areas read as transparent (one check = 4 source px)."""
    im = Image.new('RGB', (w, h), TILE_A)
    d = ImageDraw.Draw(im)
    c = 4 * s
    for y in range(0, h, c):
        for x in range((y // c) % 2 * c, w, 2 * c): d.rectangle([x, y, x + c - 1, y + c - 1], fill=TILE_B)
    return im


def pack_sheet(pack_dir, scale):
    name = os.path.basename(pack_dir).replace('Tiny_Rangers_', '').replace('Tiny_Ranger_', '').replace('_', ' ')
    files = sorted(glob.glob(os.path.join(pack_dir, '**', '*.png'), recursive=True), key=natural)
    groups = {}
    for f in files:
        rel = os.path.relpath(os.path.dirname(f), pack_dir)
        parts = [p for p in rel.split(os.sep) if p != '.']
        if parts and parts[0].lower().startswith('tiny ranger'): parts = parts[1:]   # inner duplicate folder level
        groups.setdefault(' / '.join(parts) or name, []).append(f)
    # layout in source pixels: per group a heading line then shelf-packed sprites
    H_HEAD = 10
    items, y = [], PAD + 14
    for g in sorted(groups, key=natural):
        y += 4
        items.append(('head', g, PAD, y)); y += H_HEAD
        x, shelf = PAD, 0
        for f in groups[g]:
            try: im = Image.open(f).convert('RGBA')
            except Exception: continue
            w, h = im.size
            if w > ROW_W - 2 * PAD:  # very large sheets: scale down to fit the row
                k = (ROW_W - 2 * PAD) / w; im = im.resize((int(w * k), int(h * k)), Image.NEAREST); w, h = im.size
            if x + w > ROW_W - PAD: x, y, shelf = PAD, y + shelf + GAP, 0
            items.append(('img', im, x, y)); x += w + GAP; shelf = max(shelf, h)
        y += shelf + GAP
    H = y + PAD
    S = scale
    sheet = checker(ROW_W * S, H * S, S)
    d = ImageDraw.Draw(sheet)
    d.rectangle([0, 0, ROW_W * S, (PAD + 12) * S], fill=BG)
    d.text((PAD * S, 3 * S), f'{name}  ({len(files)} sprites)', font=font(9 * S), fill=(255, 225, 77))
    hf = font(7 * S)
    for kind, v, x, yy in items:
        if kind == 'head':
            d.rectangle([0, (yy - 2) * S, ROW_W * S, (yy + H_HEAD - 1) * S], fill=BG)
            d.text((x * S, (yy - 1) * S), v, font=hf, fill=(232, 232, 240))
        else:
            big = v.resize((v.width * S, v.height * S), Image.NEAREST)
            sheet.paste(big, (x * S, yy * S), big)
    return name, sheet, len(files)


packs = sorted(d for d in glob.glob(os.path.join(SRC, '*')) if os.path.isdir(d))
sheets, total = [], 0
for p in packs:
    name, sh, n = pack_sheet(p, SCALE)
    total += n
    fn = os.path.join(OUT, f"{name.replace(' ', '_')}_{SCALE}x.png")
    sh.save(fn, optimize=True)
    sheets.append((name, p))
    print(f'{name:22s} {n:4d} sprites -> {sh.size[0]}x{sh.size[1]}')

# combined overview: every pack, stacked two columns wide, at the overview scale
cols = 2
parts = [pack_sheet(p, OVER)[1] for _, p in sheets]
colH = [0] * cols; place = []
for im in parts:
    c = colH.index(min(colH)); place.append((c, colH[c])); colH[c] += im.height
W = ROW_W * OVER * cols
over = Image.new('RGB', (W, max(colH)), BG)
for im, (c, yy) in zip(parts, place): over.paste(im, (c * ROW_W * OVER, yy))
over.save(os.path.join(OUT, f'Tiny_Rangers_full_kit_{OVER}x.png'), optimize=True)
print(f'overview: {total} sprites -> {over.size[0]}x{over.size[1]}')
