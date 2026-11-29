# Tiny Ranger

A mobile-landscape roguelite shooter built with Phaser 3 + TypeScript from the Tiny Rangers asset packs.
Installed as a home-screen web app (offline-capable), deployed to GitHub Pages on every push to `main`.

**Play:** https://dianteclark.github.io/TinyRanger/

## What's in it
- **Expedition** (6 worlds, branching biome choices) and **Grand Tour** (all 16 biomes, unlocked at Expedition tier 3)
- 18 biomes (incl. seasonal Winter Village / Hallow Hills), 207 enemies, 18 bosses, 410 weapons, 34 power-ups
- 6 classes with passives + skills, 10 difficulty tiers, 8 lab upgrades bought with crystals
- Tiny House hub (5 floors): class beds, expedition map, records, lab, weapon rack, bestiary, settings
- Autosave every room, procedural chiptune SFX + music, haptics, pixel-perfect scaling on any phone

## Controls
Touch: drag the left half to move, hold the right half to fire (auto-aim), skill + swap buttons bottom-right;
the fire button becomes open/take/buy/go near interactables. Keyboard: WASD, Space/J fire, E interact, Q swap, K/Shift skill.

## Debug URL flags
`?play` skip menus · `?god` invulnerable · `?bot` autopilot (QA) · `?biome=desert` · `?room=boss|shop|treasure` ·
`?w=<weaponId>` · `?depth=N` · `?events` seasonal biomes · `?inset=N` fake notch insets

## Tools
```sh
python3 tools/build_atlas.py .      # pack assets-src/ into atlases (+ verify_atlas.py)
python3 tools/build_fonts.py        # outlined bitmap fonts
python3 tools/build_hub.py          # Tiny House floors
python3 tools/build_decor.py        # per-biome decoration sprites from src/map/biomes.json
npx tsx tools/gen_enemies.ts        # enemy + boss rosters from pack animations
npx tsx tools/gen_weapons.ts        # weapons from every pack
npx tsx tools/check_frames.ts       # every referenced frame exists
npx tsx tools/biome_sheet.ts        # render a room per biome for visual QA
python3 tools/botrun.py "<url>?bot&god" out 120   # autopilot soak test
```

## Assets

- `assets-src/<pack>/` — the original Tiny Rangers packs, one folder per pack.
- `public/assets/atlases/<pack>.json` + `<pack>-N.png` — Phaser **multiatlas** per pack (trimmed, extruded).
- `public/assets/atlases/<pack>.anims.json` — numbered frame sequences grouped as animations.
- `public/assets/tilesets/<pack>__<name>.png` — full tileset sheets, untouched (for tilemaps).
- `public/assets/manifest.json` — list of packs for the preloader.

Frame names are the path inside the pack, lowercased, spaces → `_`, `&` → `and`, no extension:

```ts
this.load.multiatlas('wood', 'assets/atlases/wood.json', 'assets/atlases/');
this.add.sprite(x, y, 'wood', 'players/blu/idle_1');
```

Rebuild after changing anything in `assets-src/`:

```sh
pip install rectpack pillow
python3 tools/build_atlas.py .
python3 tools/verify_atlas.py .   # checks every frame is pixel-identical to its source
```

## Game

```sh
npm install
npm run dev            # local dev server
npm run build          # production build into dist/ (deployed to GitHub Pages on push to main)
npx tsx tools/preview.ts wood 1 6 preview   # render generated rooms to PNG for review
```

### Maps

Rooms are a grid of three terrain levels (`src/map/grid.ts`): **pit < floor < wall**.
`src/map/generate.ts` builds rooms from rectangles, then `clean()` + `validate()` enforce:
no 1-tile-thin walls/pits/corridors, no diagonal-only contacts, pits never touch walls,
all floor connected. `src/map/render.ts` draws every tile from its neighbors using the
artist's rules (1px outlines, rounded outer corners, single-pixel inner corners, cliff
face on a wall's bottom row, shadow under faces, lip on a pit's top row). Decor never
covers an outline.
