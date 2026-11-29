/**
 * Render generated rooms to PNG for visual QA (same code the game uses).
 *   npx tsx tools/preview.ts [biome] [seedFrom] [count] [outDir]
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync } from 'node:fs';
import { generateRoom, validate } from '../src/map/generate';
import { placeDecor, renderDecor, renderTerrain } from '../src/map/render';
import { TERRAIN } from '../src/map/tilesets';

const [biome = 'wood', from = '1', count = '4', outDir = 'preview'] = process.argv.slice(2);
const spec = TERRAIN[biome];
const img = await loadImage(`public/assets/tilesets/${spec.file}`);
mkdirSync(outDir, { recursive: true });
const SCALE = 2;
for (let seed = +from; seed < +from + +count; seed++) {
  const g = generateRoom({ w: 34, h: 22, seed });
  const errs = validate(g);
  const c = createCanvas(g.w * 16, g.h * 16);
  const ctx = c.getContext('2d');
  renderTerrain(ctx as never, img, g, spec);
  renderDecor(ctx as never, img, placeDecor(g, spec, seed));
  const big = createCanvas(c.width * SCALE, c.height * SCALE);
  const bctx = big.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(c, 0, 0, big.width, big.height);
  const file = `${outDir}/${biome}_${seed}.png`;
  writeFileSync(file, big.toBuffer('image/png'));
  console.log(file, errs.length ? `INVALID: ${errs.slice(0, 3).join('; ')}` : 'ok');
}
