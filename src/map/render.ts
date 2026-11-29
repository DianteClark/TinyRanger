import { Grid, T } from './grid';
import { Rng } from './rng';
import type { Piece, Rect, TerrainSpec } from './tilesets';

/** The subset of CanvasRenderingContext2D we need (works in browsers and @napi-rs/canvas). */
export interface Ctx2D {
  imageSmoothingEnabled: boolean;
  globalAlpha: number;
  fillStyle: unknown;
  fillRect(x: number, y: number, w: number, h: number): void;
  drawImage(img: unknown, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
}

const S = 16;

export function renderTerrain(ctx: Ctx2D, img: unknown, g: Grid, spec: TerrainSpec) {
  ctx.imageSmoothingEnabled = false;
  const tile = (t: Piece, x: number, y: number) => {
    if (Array.isArray(t)) ctx.drawImage(img, t[0] * S, t[1] * S, S, S, x * S, y * S, S, S);
    else ctx.drawImage(img, t.fill[0] * S + 8, t.fill[1] * S + 8, 1, 1, x * S, y * S, S, S);
  };
  const px = (p: readonly [number, number] | 'outline', dx: number, dy: number, w = 1, h = 1) => {
    if (p === 'outline') { ctx.fillStyle = '#000000'; ctx.fillRect(dx, dy, w, h); }
    else ctx.drawImage(img, p[0], p[1], 1, 1, dx, dy, w, h);
  };
  // rounded outer corners: exact pixels on classic sheets, otherwise darken the surface
  const corner = (which: 'wall' | 'floor', dx: number, dy: number, w: number, h: number) => {
    const exact = spec.px?.[which === 'wall' ? 'wallCorner' : 'floorCorner'];
    if (exact) { px(exact, dx, dy, w, h); return; }
    ctx.globalAlpha = 0.45; ctx.fillStyle = '#000000'; ctx.fillRect(dx, dy, w, h); ctx.globalAlpha = 1;
  };
  const O = 'outline' as const;

  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const X = x * S, Y = y * S;
      const t = g.get(x, y);

      if (t === T.WALL) {
        if (g.isFace(x, y)) {
          tile(spec.wallFace, x, y);
          // side outline unless the neighbor is also a face (continuous cliff)
          if (!g.isFace(x - 1, y)) px(O, X, Y, 1, S);
          if (!g.isFace(x + 1, y)) px(O, X + S - 1, Y, 1, S);
        } else {
          tile(spec.wallTop, x, y);
          const n = !g.isWall(x, y - 1), w = !g.isWall(x - 1, y), e = !g.isWall(x + 1, y);
          if (n) px(O, X, Y, S, 1);
          if (w) px(O, X, Y, 1, S);
          if (e) px(O, X + S - 1, Y, 1, S);
          if (n && w) { corner('wall', X + 1, Y + 1, 2, 1); corner('wall', X + 1, Y + 2, 1, 1); }
          if (n && e) { corner('wall', X + S - 3, Y + 1, 2, 1); corner('wall', X + S - 2, Y + 2, 1, 1); }
          // concave corners: single outline pixel
          if (!n && !w && !g.isWall(x - 1, y - 1)) px(O, X, Y);
          if (!n && !e && !g.isWall(x + 1, y - 1)) px(O, X + S - 1, Y);
        }
      } else if (t === T.FLOOR) {
        tile(g.isWall(x, y - 1) ? spec.floorShadow : spec.floor, x, y);
        // floor owns the outline toward pits (except the pit lip row, which draws itself on top)
        const n = g.isPit(x, y - 1), w = g.isPit(x - 1, y), e = g.isPit(x + 1, y);
        if (n) px(O, X, Y, S, 1);
        if (w) px(O, X, Y, 1, S);
        if (e) px(O, X + S - 1, Y, 1, S);
        if (n && w) { corner('floor', X + 1, Y + 1, 2, 1); corner('floor', X + 1, Y + 2, 1, 1); }
        if (n && e) { corner('floor', X + S - 3, Y + 1, 2, 1); corner('floor', X + S - 2, Y + 2, 1, 1); }
        if (!n && !w && g.isPit(x - 1, y - 1)) px(O, X, Y);
        if (!n && !e && g.isPit(x + 1, y - 1)) px(O, X + S - 1, Y);
      } else {
        tile(g.isPitTop(x, y) ? spec.pitTop : spec.pit, x, y);
      }
    }
}

export interface DecorItem {
  src: Rect;
  x: number; // top-left in room pixels
  y: number;
}

/** Deterministic decoration placement. Wall decor stays fully inside wall top cells. */
export function placeDecor(g: Grid, spec: TerrainSpec, seed: number): DecorItem[] {
  const rng = new Rng(seed ^ 0x9e3779b9);
  const used = new Uint8Array(g.w * g.h);
  const out: DecorItem[] = [];
  const surface = (x: number, y: number) => g.in(x, y) && g.isWall(x, y) && !g.isFace(x, y);

  const tryPlace = (r: Rect, density: number) => {
    const fw = Math.ceil(r[2] / S), fh = Math.ceil(r[3] / S);
    for (let y = 0; y <= g.h - fh; y++)
      for (let x = 0; x <= g.w - fw; x++) {
        if (!rng.chance(density)) continue;
        let ok = true;
        for (let j = 0; j < fh && ok; j++) for (let i = 0; i < fw && ok; i++)
          if (!surface(x + i, y + j) || used[(y + j) * g.w + x + i]) ok = false;
        if (!ok) continue;
        // keep 2px clear of any outlined edge so decor never covers an outline or rounded corner
        let left = x * S, right = (x + fw) * S, top = y * S;
        const bottom = (y + fh) * S;
        for (let j = 0; j < fh; j++) {
          if (!g.isWall(x - 1, y + j)) left = x * S + 2;
          if (!g.isWall(x + fw, y + j)) right = (x + fw) * S - 2;
        }
        for (let i = 0; i < fw; i++) if (!g.isWall(x + i, y - 1)) top = y * S + 2;
        if (right - left < r[2] || bottom - top < r[3]) continue;
        for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) used[(y + j) * g.w + x + i] = 1;
        out.push({
          src: r,
          x: left + Math.floor((right - left - r[2]) / 2),
          y: bottom - r[3], // sit on the bottom of the footprint
        });
      }
  };
  const d = spec.decor;
  for (const r of d.wallBig) tryPlace(r, 0.05);
  for (const r of d.wallMid) tryPlace(r, 0.03);
  for (const r of d.wallSmall) tryPlace(r, 0.03);

  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== T.FLOOR || g.isWall(x, y - 1) || !rng.chance(0.035)) continue;
      const r = rng.pick(d.floor);
      const fw = Math.ceil(r[2] / S);
      let ok = true;
      for (let i = 0; i < fw; i++)
        for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++)
          if (g.get(x + i + k, y + j) !== T.FLOOR || used[y * g.w + x + i]) ok = false;
      if (!ok) continue;
      for (let i = 0; i < fw; i++) used[y * g.w + x + i] = 1;
      out.push({ src: r, x: x * S + Math.floor((fw * S - r[2]) / 2), y: y * S + Math.floor((S - r[3]) / 2) });
    }
  return out.sort((a, b) => a.y + a.src[3] - (b.y + b.src[3]));
}

export function renderDecor(ctx: Ctx2D, img: unknown, items: DecorItem[]) {
  for (const it of items) ctx.drawImage(img, it.src[0], it.src[1], it.src[2], it.src[3], it.x, it.y, it.src[2], it.src[3]);
}
