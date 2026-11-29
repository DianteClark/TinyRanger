# Tiny Ranger

Mobile landscape roguelite shooter (Phaser 3 + TypeScript, installed as a home-screen web app).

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
