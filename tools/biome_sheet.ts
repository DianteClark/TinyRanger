/** Render one generated room per biome into a single contact sheet for visual QA. */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { generateRoom } from '../src/map/generate';
import { placeDecor, renderDecor, renderTerrain } from '../src/map/render';
import { TERRAIN } from '../src/map/tilesets';

const keys = (process.argv[2] ?? Object.keys(TERRAIN).join(',')).split(',');
const out = process.argv[3] ?? 'preview/biomes.png';
const seed = Number(process.argv[4] ?? 3);
const W = 30, H = 18, cols = 2;
const sheet = createCanvas(cols * W * 16 + (cols - 1) * 8, Math.ceil(keys.length / cols) * (H * 16 + 8));
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#ffffff'; sctx.fillRect(0, 0, sheet.width, sheet.height);
for (let i = 0; i < keys.length; i++) {
  const spec = TERRAIN[keys[i]];
  const img = await loadImage(`public/assets/tilesets/${spec.file}`);
  const g = generateRoom({ w: W, h: H, seed: seed + i, islands: 3, bites: 6, pits: 2 });
  const c = createCanvas(W * 16, H * 16);
  const ctx = c.getContext('2d');
  renderTerrain(ctx as never, img, g, spec);
  renderDecor(ctx as never, img, placeDecor(g, spec, seed + i));
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 90, 12); ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.fillText(keys[i], 3, 10);
  sctx.drawImage(c, (i % cols) * (W * 16 + 8), Math.floor(i / cols) * (H * 16 + 8));
}
writeFileSync(out, sheet.toBuffer('image/png'));
console.log('wrote', out);
