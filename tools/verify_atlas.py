#!/usr/bin/env python3
"""Rebuild every source PNG from the packed atlases and assert pixel equality."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops

sys.path.insert(0, str(Path(__file__).parent))
from build_atlas import norm, is_tileset, slices  # noqa: E402

root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
atl = root / "public/assets/atlases"
bad = total = 0
for pack in sorted((root / "assets-src").iterdir()):
    data = json.loads((atl / f"{pack.name}.json").read_text())
    lookup = {}
    for t in data["textures"]:
        sheet = Image.open(atl / t["image"]).convert("RGBA")
        for f in t["frames"]:
            lookup[f["filename"]] = (sheet, f)
    for p in pack.rglob("*.png"):
        rel = p.relative_to(pack)
        orig = Image.open(p).convert("RGBA")
        if is_tileset(rel, orig):
            continue
        total += 1
        sw = slices(rel, orig)
        names = [norm(rel)] if not sw else [f"{norm(rel)}#{i}" for i in range(orig.width // sw)]
        rebuilt = Image.new("RGBA", orig.size, (0, 0, 0, 0))
        for i, n in enumerate(names):
            sheet, f = lookup[n]
            fr, ss = f["frame"], f["spriteSourceSize"]
            rebuilt.paste(sheet.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"])), (ss["x"] + i * (sw or 0), ss["y"]))
        o = orig.copy()
        o.putdata([px if px[3] else (0, 0, 0, 0) for px in o.get_flattened_data()] if hasattr(o, 'get_flattened_data') else [px if px[3] else (0, 0, 0, 0) for px in o.getdata()])
        if ImageChops.difference(o, rebuilt).getbbox():
            bad += 1
            print("MISMATCH", pack.name, rel)
print(f"{total - bad}/{total} frames identical")
sys.exit(1 if bad else 0)
