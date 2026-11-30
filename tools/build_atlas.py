#!/usr/bin/env python3
"""Pack assets-src/<pack>/**.png into Phaser multiatlases.

Output (public/assets/):
  atlases/<pack>.json + <pack>-<n>.png   Phaser multiatlas (trimmed, 1px extruded)
  atlases/<pack>.anims.json              {animBase: [frameName, ...]} for numbered sequences
  tilesets/<pack>__<name>.png            full tileset sheets, copied untouched (used by tilemaps)
  manifest.json                          pack list for the preloader

Frame names: path inside the pack, lowercased, spaces -> '_', '&' -> 'and', no extension.
  e.g. "enemies/enemy_1/enemy_1_idle_1"

Usage: python3 tools/build_atlas.py [repo_root]
"""
import json
import re
import shutil
import sys
from pathlib import Path

from PIL import Image
from rectpack import newPacker, MaxRectsBssf

MAX = 2048
PAD = 1      # transparent gap between frames
EXTRUDE = 1  # duplicated edge pixels around each frame (prevents bleeding)


def norm(rel: Path) -> str:
    s = str(rel.with_suffix("")).lower().replace("&", "and")
    s = re.sub(r"\s+", "_", s)
    return s


SLICE_NAMES = ("energy_barrier", "water_drops", "melee_attack", "paralisys")


# Weapon images that are really 2-3 frame strips (bow draw, staff glow, recoil...). Shown whole they
# read as a doubled weapon, so the frame name keeps only the first frame; the rest become name#1, name#2.
STRIPS = {
    ("forest", "enemies/enemy_33/bow"): 2, ("desert", "enemies/enemy_74/bow"): 2,
    ("peak", "enemies/enemy_54/magic_staff"): 2, ("vulcano", "enemies/enemy_64/bow"): 2,
    ("vulcano", "enemies/enemy_63/sniper"): 2, ("underwater", "enemies/enemy_108/harpoon"): 2,
    ("lost_world", "enemies/enemy_11/staff"): 3, ("castle", "enemies/enemy_121/machinegun"): 2,
    ("void_realm", "enemies/enemy_157/gun"): 3, ("halloween", "enemies/enemy_10/staff"): 3,
    ("forest", "enemies/enemy_27/magic_staff"): 2, ("city", "enemies/enemy_4/grande_launcher"): 2,
    ("cave", "weapons/hapoon/harpoon"): 2, ("cave", "weapons/pistols/pistol_21"): 2,
    ("cave", "weapons/rifle/rifle_20/rifle_20"): 2, ("desert", "weapons/heavy/heavy_27"): 2,
    ("tiny_house", "weapons/slingshot/slingshot"): 3, ("underwater", "weapons/harpoon/harpoon_2"): 2,
    ("vulcano", "weapons/heavy/heavy_16"): 2, ("vulcano", "weapons/pistols/pistol_36"): 2,
    ("vulcano", "weapons/rifle/rifle_37"): 2,
}


def strip_parts(name: str, im: Image.Image, n: int):
    """Cut at the transparent gaps between frames when there are exactly n blobs, else into equal widths."""
    a = im.getchannel("A").load()
    W, H = im.size
    filled = [any(a[x, y] for y in range(H)) for x in range(W)]
    blobs, s0 = [], None
    for x, f in enumerate(filled + [False]):
        if f and s0 is None:
            s0 = x
        if not f and s0 is not None:
            blobs.append((s0, x)); s0 = None
    if len(blobs) == n:
        cuts = [0] + [(blobs[i][1] + blobs[i + 1][0]) // 2 for i in range(n - 1)] + [W]
    else:
        cuts = [round(i * W / n) for i in range(n + 1)]
    return [(name if i == 0 else f"{name}#{i}", im.crop((cuts[i], 0, cuts[i + 1], H))) for i in range(n)]


def slices(rel: Path, im: Image.Image):
    """Horizontal sprite strips -> list of frame widths, or None to keep whole.
    Bullet strips are [shadow, muzzle flash, bullet, impact1, impact2] at h x h."""
    name = rel.name.lower()
    w, h = im.size
    if ("bullet" in name and w % h == 0 and w // h >= 4) or (rel.stem.lower() in SLICE_NAMES and w % h == 0):
        return h
    if rel.parent.name.lower() in ("bow", "bows") and w % 2 == 0 and w > h * 2:
        return w // 2
    # props: [object, white hit-flash] or short animations in 16px columns
    if rel.parent.name.lower() == "tileset" and "stairs" not in name and w % 16 == 0 and w > 16 and h in (16, 32):
        return 16
    return None


def is_tileset(rel: Path, im: Image.Image) -> bool:
    name = rel.name.lower()
    if "tileset" in name:
        return True
    return False


def extrude_paste(dst: Image.Image, src: Image.Image, x: int, y: int, e: int):
    w, h = src.size
    dst.paste(src, (x, y))
    if e <= 0:
        return
    for i in range(1, e + 1):
        dst.paste(src.crop((0, 0, w, 1)), (x, y - i))
        dst.paste(src.crop((0, h - 1, w, h)), (x, y + h - 1 + i))
        dst.paste(src.crop((0, 0, 1, h)), (x - i, y))
        dst.paste(src.crop((w - 1, 0, w, h)), (x + w - 1 + i, y))
    # corners
    for cx, cy, px, py in [(0, 0, -1, -1), (w - 1, 0, 1, -1), (0, h - 1, -1, 1), (w - 1, h - 1, 1, 1)]:
        c = src.getpixel((cx, cy))
        for i in range(1, e + 1):
            for j in range(1, e + 1):
                dst.putpixel((x + cx + px * i, y + cy + py * j), c)


def build_pack(pack_dir: Path, out_atlas: Path, out_tiles: Path):
    key = pack_dir.name
    frames = []  # (name, trimmed_img, sprite_source_rect, source_size)
    tilesets = []
    for p in sorted(pack_dir.rglob("*.png")):
        rel = p.relative_to(pack_dir)
        im = Image.open(p).convert("RGBA")
        if is_tileset(rel, im):
            dst = out_tiles / f"{key}__{norm(Path(rel.name))}.png"
            shutil.copyfile(p, dst)
            tilesets.append(dst.name)
            continue
        sw = slices(rel, im)
        strip_n = STRIPS.get((key, norm(rel)))
        parts = strip_parts(norm(rel), im, strip_n) if strip_n else [(norm(rel), im)] if not sw else [
            (f"{norm(rel)}#{i}", im.crop((i * sw, 0, (i + 1) * sw, im.height))) for i in range(im.width // sw)]
        for name, part in parts:
            bbox = part.getchannel("A").getbbox()
            if bbox is None:  # fully transparent: keep a 1x1 frame so lookups don't fail
                bbox = (0, 0, 1, 1)
            frames.append((name, part.crop(bbox), bbox, part.size))

    names = [f[0] for f in frames]
    dupes = {n for n in names if names.count(n) > 1}
    if dupes:
        raise SystemExit(f"[{key}] duplicate frame names: {sorted(dupes)[:5]}")

    border = PAD + EXTRUDE
    packer = newPacker(rotation=False, pack_algo=MaxRectsBssf)
    for i, (_, img, _, _) in enumerate(frames):
        packer.add_rect(img.width + 2 * border, img.height + 2 * border, rid=i)
    for _ in range(16):
        packer.add_bin(MAX, MAX)
    packer.pack()
    placed = packer.rect_list()
    if len(placed) != len(frames):
        raise SystemExit(f"[{key}] could not pack all frames")

    bins = {}
    for b, x, y, w, h, rid in placed:
        bins.setdefault(b, []).append((x, y, w, h, rid))

    textures = []
    for bi, (b, rects) in enumerate(sorted(bins.items())):
        W = max(x + w for x, y, w, h, _ in rects)
        H = max(y + h for x, y, w, h, _ in rects)
        sheet = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        tframes = []
        for x, y, w, h, rid in rects:
            name, img, bbox, size = frames[rid]
            fx, fy = x + border, y + border
            extrude_paste(sheet, img, fx, fy, EXTRUDE)
            trimmed = bbox != (0, 0, size[0], size[1])
            tframes.append({
                "filename": name,
                "rotated": False,
                "trimmed": trimmed,
                "frame": {"x": fx, "y": fy, "w": img.width, "h": img.height},
                "spriteSourceSize": {"x": bbox[0], "y": bbox[1], "w": img.width, "h": img.height},
                "sourceSize": {"w": size[0], "h": size[1]},
            })
        img_name = f"{key}-{bi}.png"
        sheet.save(out_atlas / img_name, optimize=True)
        tframes.sort(key=lambda f: f["filename"])
        textures.append({"image": img_name, "format": "RGBA8888",
                         "size": {"w": W, "h": H}, "scale": 1, "frames": tframes})

    (out_atlas / f"{key}.json").write_text(json.dumps({"textures": textures}, separators=(",", ":")))

    # numbered sequences -> animations
    groups = {}
    for n in names:
        m = re.match(r"^(.*?)_?(\d+)$", n)
        if m:
            groups.setdefault(m.group(1), []).append((int(m.group(2)), n))
    anims = {base: [n for _, n in sorted(v)] for base, v in sorted(groups.items()) if len(v) >= 2}
    (out_atlas / f"{key}.anims.json").write_text(json.dumps(anims, indent=1))

    return {"key": key, "textures": [t["image"] for t in textures], "frames": len(frames),
            "anims": len(anims), "tilesets": tilesets}


def main():
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    src = root / "assets-src"
    out = root / "public" / "assets"
    out_atlas, out_tiles = out / "atlases", out / "tilesets"
    for d in (out_atlas, out_tiles):
        shutil.rmtree(d, ignore_errors=True)
        d.mkdir(parents=True)
    packs = []
    for pack in sorted(p for p in src.iterdir() if p.is_dir()):
        info = build_pack(pack, out_atlas, out_tiles)
        packs.append(info)
        print(f"{info['key']:18} frames={info['frames']:4} sheets={len(info['textures'])} "
              f"anims={info['anims']:3} tilesets={len(info['tilesets'])}")
    (out / "manifest.json").write_text(json.dumps({"packs": packs}, indent=1))


if __name__ == "__main__":
    main()
