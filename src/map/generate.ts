import { Grid, T } from './grid';
import { Rng } from './rng';

export interface RoomOptions {
  w: number;
  h: number;
  seed: number;
  islands?: number; // interior wall blocks
  bites?: number; // wall blocks attached to the border
  pits?: number;
}

/**
 * Rules every room must satisfy so the tileset can draw it without seams:
 *  - every WALL / PIT / FLOOR cell belongs to at least one 2x2 block of its own kind
 *    (no 1-tile-thin walls, pits or corridors; every wall has a top row + a face row)
 *  - no diagonal-only contact (checkerboard 2x2) between kinds
 *  - pits never touch walls, not even diagonally (always floor between them)
 *  - all floor is connected
 */
export function validate(g: Grid): string[] {
  const errs: string[] = [];
  const in2x2 = (x: number, y: number, t: T) => {
    for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const ax = x + ox, ay = y + oy;
      if (g.get(ax, ay) === t && g.get(ax + 1, ay) === t && g.get(ax, ay + 1) === t && g.get(ax + 1, ay + 1) === t) return true;
    }
    return false;
  };
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const t = g.get(x, y);
      if (!in2x2(x, y, t)) errs.push(`thin ${t} at ${x},${y}`);
      if (t === T.PIT)
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (g.isWall(x + i, y + j)) errs.push(`pit touches wall at ${x},${y}`);
      // diagonal-only contact
      const a = g.get(x, y), b = g.get(x + 1, y), c = g.get(x, y + 1), d = g.get(x + 1, y + 1);
      if (a === d && b === c && a !== b) errs.push(`diagonal at ${x},${y}`);
    }
  if (!floorConnected(g)) errs.push('floor not connected');
  return errs;
}

function floorConnected(g: Grid): boolean {
  const seen = new Uint8Array(g.w * g.h);
  let start = -1, total = 0;
  for (let i = 0; i < g.cells.length; i++) if (g.cells[i] === T.FLOOR) { total++; if (start < 0) start = i; }
  if (start < 0) return false;
  const st = [start];
  seen[start] = 1;
  let n = 0;
  while (st.length) {
    const i = st.pop()!;
    n++;
    const x = i % g.w, y = (i / g.w) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!g.in(nx, ny)) continue;
      const k = ny * g.w + nx;
      if (!seen[k] && g.cells[k] === T.FLOOR) { seen[k] = 1; st.push(k); }
    }
  }
  return n === total;
}

/** Repair pass: nudges cells until validate() passes. Prefers removing features over adding walls. */
export function clean(g: Grid, maxIter = 50) {
  for (let it = 0; it < maxIter; it++) {
    let changed = false;
    const set = (x: number, y: number, t: T) => { if (g.in(x, y) && g.get(x, y) !== t) { g.set(x, y, t); changed = true; } };
    const in2x2 = (x: number, y: number, t: T) => {
      for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        const ax = x + ox, ay = y + oy;
        if (g.get(ax, ay) === t && g.get(ax + 1, ay) === t && g.get(ax, ay + 1) === t && g.get(ax + 1, ay + 1) === t) return true;
      }
      return false;
    };
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        const t = g.get(x, y);
        if (t === T.PIT) {
          let touches = false;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (g.isWall(x + i, y + j)) touches = true;
          if (touches || !in2x2(x, y, T.PIT)) set(x, y, T.FLOOR);
        } else if (t === T.WALL && !in2x2(x, y, T.WALL)) set(x, y, T.FLOOR);
        else if (t === T.FLOOR && !in2x2(x, y, T.FLOOR)) set(x, y, T.WALL);
      }
    for (let y = -1; y < g.h; y++)
      for (let x = -1; x < g.w; x++) {
        const a = g.get(x, y), b = g.get(x + 1, y), c = g.get(x, y + 1), d = g.get(x + 1, y + 1);
        if (a === d && b === c && a !== b) {
          // fill the checkerboard toward the higher terrain
          const hi = Math.max(a, b) as T;
          if (a !== hi) { set(x, y, hi); set(x + 1, y + 1, hi); } else { set(x + 1, y, hi); set(x, y + 1, hi); }
        }
      }
    // seal off floor pockets not connected to the main area
    const main = largestFloorRegion(g);
    for (let i = 0; i < g.cells.length; i++) if (g.cells[i] === T.FLOOR && !main.has(i)) { g.cells[i] = T.WALL; changed = true; }
    if (!changed) return;
  }
}

function largestFloorRegion(g: Grid): Set<number> {
  const seen = new Uint8Array(g.w * g.h);
  let best = new Set<number>();
  for (let s = 0; s < g.cells.length; s++) {
    if (seen[s] || g.cells[s] !== T.FLOOR) continue;
    const region = new Set<number>([s]);
    const st = [s];
    seen[s] = 1;
    while (st.length) {
      const i = st.pop()!;
      const x = i % g.w, y = (i / g.w) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (!g.in(nx, ny)) continue;
        const k = ny * g.w + nx;
        if (!seen[k] && g.cells[k] === T.FLOOR) { seen[k] = 1; region.add(k); st.push(k); }
      }
    }
    if (region.size > best.size) best = region;
  }
  return best;
}

/** True if every cell of the rect grown by `m` is FLOOR (keeps corridors >= m wide). */
function clear(g: Grid, x: number, y: number, w: number, h: number, m: number) {
  for (let j = y - m; j < y + h + m; j++) for (let i = x - m; i < x + w + m; i++) {
    if (!g.in(i, j)) continue; // border is wall; allowed for bites
    if (g.get(i, j) !== T.FLOOR) return false;
  }
  return true;
}

export function generateRoom(o: RoomOptions): Grid {
  for (let attempt = 0; attempt < 20; attempt++) {
    const rng = new Rng(o.seed * 7919 + attempt);
    const g = new Grid(o.w, o.h, T.FLOOR);
    // border: 3 rows on top (surface + face visible), 2 elsewhere
    g.rect(0, 0, o.w, 3, T.WALL);
    g.rect(0, o.h - 2, o.w, 2, T.WALL);
    g.rect(0, 0, 2, o.h, T.WALL);
    g.rect(o.w - 2, 0, 2, o.h, T.WALL);

    // bites: wall blocks growing out of the border
    let n = o.bites ?? 6;
    for (let tries = 0; n > 0 && tries < 200; tries++) {
      const side = rng.int(0, 3);
      const len = rng.int(2, 6), depth = rng.int(2, 4);
      let x: number, y: number, w: number, h: number;
      if (side === 0) { w = len; h = depth + 1; x = rng.int(4, o.w - 4 - w); y = 3; }
      else if (side === 1) { w = len; h = depth; x = rng.int(4, o.w - 4 - w); y = o.h - 2 - h; }
      else if (side === 2) { w = depth; h = len + 1; x = 2; y = rng.int(5, o.h - 4 - h); }
      else { w = depth; h = len + 1; x = o.w - 2 - w; y = rng.int(5, o.h - 4 - h); }
      // must touch the border but keep 2 floor tiles from other features
      if (!clearExcept(g, x, y, w, h, 2, side, o)) continue;
      g.rect(x, y, w, h, T.WALL);
      n--;
    }
    // islands
    n = o.islands ?? 4;
    for (let tries = 0; n > 0 && tries < 200; tries++) {
      const w = rng.int(2, 5), h = rng.int(3, 4);
      const x = rng.int(4, o.w - 4 - w), y = rng.int(5, o.h - 4 - h);
      if (!clear(g, x, y, w, h, 2)) continue;
      g.rect(x, y, w, h, T.WALL);
      n--;
    }
    // pits
    n = o.pits ?? 2;
    for (let tries = 0; n > 0 && tries < 200; tries++) {
      const w = rng.int(2, 6), h = rng.int(2, 4);
      const x = rng.int(4, o.w - 4 - w), y = rng.int(5, o.h - 4 - h);
      if (!clear(g, x, y, w, h, 2)) continue;
      g.rect(x, y, w, h, T.PIT);
      n--;
    }
    clean(g);
    if (validate(g).length === 0) return g;
  }
  throw new Error(`could not generate a clean room for seed ${o.seed}`);
}

/** Like clear(), but ignores the border side the bite attaches to. */
function clearExcept(g: Grid, x: number, y: number, w: number, h: number, m: number, side: number, o: RoomOptions) {
  for (let j = y - m; j < y + h + m; j++) for (let i = x - m; i < x + w + m; i++) {
    if (!g.in(i, j)) continue;
    const onBorder = (side === 0 && j < 3) || (side === 1 && j >= o.h - 2) || (side === 2 && i < 2) || (side === 3 && i >= o.w - 2);
    if (onBorder) continue;
    if (g.get(i, j) !== T.FLOOR) return false;
  }
  return true;
}
