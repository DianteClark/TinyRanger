import { Grid, T } from '../map/grid';
import { Rng } from '../map/rng';

export const TILE = 16;

/** Spatial queries over a room grid: collision, line of sight, flow-field pathing. */
export class World {
  private walk: Int16Array; // BFS distance (ground units)
  private fly: Int16Array; // BFS distance (flyers cross pits)
  private target = -1;
  /** Extra solid cells (props). Flyers pass over them. */
  solidExtra: (cx: number, cy: number) => boolean = () => false;

  constructor(readonly g: Grid) {
    this.walk = new Int16Array(g.w * g.h);
    this.fly = new Int16Array(g.w * g.h);
  }

  get pw() { return this.g.w * TILE; }
  get ph() { return this.g.h * TILE; }

  cell(px: number) { return Math.floor(px / TILE); }

  blocked(px: number, py: number, flying = false) {
    const cx = this.cell(px), cy = this.cell(py);
    const t = this.g.get(cx, cy);
    return flying ? t === T.WALL : t !== T.FLOOR || this.solidExtra(cx, cy);
  }

  /** Force flow fields to rebuild (a prop was destroyed). */
  invalidateFlow() {
    this.target = -1;
  }

  /** Bullets are stopped only by walls. */
  wallAt(px: number, py: number) {
    return this.g.get(this.cell(px), this.cell(py)) === T.WALL;
  }

  /** Box (centered x, bottom y) collision. */
  boxHits(x: number, y: number, hw: number, h: number, flying = false) {
    const l = x - hw, r = x + hw - 0.01, t = y - h, b = y - 0.01;
    return this.blocked(l, t, flying) || this.blocked(r, t, flying) || this.blocked(l, b, flying) || this.blocked(r, b, flying);
  }

  /** Move a box with axis separation (slides along walls). Returns which axes were blocked. */
  move(o: { x: number; y: number }, dx: number, dy: number, hw: number, h: number, flying = false) {
    let hitX = false, hitY = false;
    // already overlapping something (a prop spawned on it, knocked into a corner): let it walk out
    if (this.boxHits(o.x, o.y, hw, h, flying)) { o.x += dx; o.y += dy; return { hitX, hitY }; }
    // sub-step so fast movers (charges, knockback) can't tunnel
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
    const sx = dx / steps, sy = dy / steps;
    for (let i = 0; i < steps; i++) {
      if (sx) { if (!this.boxHits(o.x + sx, o.y, hw, h, flying)) o.x += sx; else hitX = true; }
      if (sy) { if (!this.boxHits(o.x, o.y + sy, hw, h, flying)) o.y += sy; else hitY = true; }
    }
    return { hitX, hitY };
  }

  /** Can a box of half-width hw slide in a straight line from (x0,y0) to (x1,y1)? (walls, pits, props) */
  sweepClear(x0: number, y0: number, x1: number, y1: number, hw: number, flying = false) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (this.boxHits(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, hw, 6, flying)) return false;
    }
    return true;
  }

  /**
   * Smooth path steering toward the player: follow the flow field a few cells ahead and aim at the
   * farthest of those cells that can be reached in a straight line (no zig-zag, no corner snagging).
   * Returns a target point, or null when there is no path.
   */
  steerTarget(x: number, y: number, hw: number, flying = false, tx?: number, ty?: number): { x: number; y: number } | null {
    if (tx !== undefined && ty !== undefined && Math.hypot(tx - x, ty - y) < 160 && this.sweepClear(x, y, tx, ty, hw, flying)) return { x: tx, y: ty };
    const f = flying ? this.fly : this.walk, g = this.g;
    let cx = this.cell(x), cy = this.cell(y);
    if (!g.in(cx, cy)) return null;
    let d = f[cy * g.w + cx];
    const pts: { x: number; y: number }[] = [];
    for (let k = 0; k < 6; k++) {
      let best = d < 0 ? 1e9 : d, bx = 0, by = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx, ny = cy + dy;
          if (!g.in(nx, ny)) continue;
          const nd = f[ny * g.w + nx];
          if (nd < 0 || nd >= best) continue;
          if (dx && dy && (f[cy * g.w + nx] < 0 || f[ny * g.w + cx] < 0)) continue;
          best = nd; bx = dx; by = dy;
        }
      if (!bx && !by) break;
      cx += bx; cy += by; d = best;
      pts.push({ x: (cx + 0.5) * TILE, y: (cy + 0.5) * TILE + 3 });
      if (d === 0) break;
    }
    if (!pts.length) return null;
    for (let i = pts.length - 1; i > 0; i--) if (this.sweepClear(x, y, pts[i].x, pts[i].y, hw, flying)) return pts[i];
    return pts[0];
  }

  /** Grid DDA: true if no wall between the two points. */
  los(x0: number, y0: number, x1: number, y1: number) {
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const n = Math.ceil(dist / 6);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.wallAt(x0 + dx * t, y0 + dy * t)) return false;
    }
    return true;
  }

  /** Recompute flow fields toward the player's cell (only when it changes). */
  updateFlow(px: number, py: number) {
    const cx = this.cell(px), cy = this.cell(py);
    const idx = cy * this.g.w + cx;
    if (idx === this.target || !this.g.in(cx, cy)) return;
    this.target = idx;
    this.bfs(this.walk, idx, (t, x, y) => t === T.FLOOR && !this.solidExtra(x, y));
    this.bfs(this.fly, idx, (t) => t !== T.WALL);
  }

  private bfs(dist: Int16Array, start: number, ok: (t: T, x: number, y: number) => boolean) {
    const g = this.g;
    dist.fill(-1);
    const q = new Int32Array(g.w * g.h);
    let h = 0, tl = 0;
    q[tl++] = start;
    dist[start] = 0;
    while (h < tl) {
      const i = q[h++];
      const x = i % g.w, y = (i / g.w) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (!g.in(nx, ny)) continue;
        const j = ny * g.w + nx;
        if (dist[j] !== -1 || !ok(g.get(nx, ny), nx, ny)) continue;
        dist[j] = dist[i] + 1;
        q[tl++] = j;
      }
    }
  }

  /** Direction (unit vector) to step toward the player along the flow field. */
  flowDir(px: number, py: number, flying = false): [number, number] | null {
    const f = flying ? this.fly : this.walk;
    const g = this.g;
    const cx = this.cell(px), cy = this.cell(py);
    if (!g.in(cx, cy)) return null;
    const here = f[cy * g.w + cx];
    let best = here < 0 ? 1e9 : here, bx = 0, by = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (!g.in(nx, ny)) continue;
        const d = f[ny * g.w + nx];
        if (d < 0) continue;
        // diagonal only if both orthogonal neighbors are open (no corner cutting)
        if (dx && dy && (f[cy * g.w + nx] < 0 || f[ny * g.w + cx] < 0)) continue;
        if (d < best) { best = d; bx = dx; by = dy; }
      }
    if (!bx && !by) return null;
    const tx = (cx + bx + 0.5) * TILE - px, ty = (cy + by + 0.5) * TILE - py;
    const l = Math.hypot(tx, ty) || 1;
    return [tx / l, ty / l];
  }

  /** One-off BFS path direction from a point toward a target (used by the QA bot). */
  pathDir(fx: number, fy: number, tx: number, ty: number): [number, number] | null {
    const g = this.g, W = g.w;
    const start = this.cell(ty) * W + this.cell(tx);
    const dist = new Int16Array(W * g.h).fill(-1);
    this.bfs(dist, start, (t, x, y) => t === T.FLOOR && !this.solidExtra(x, y));
    const cx = this.cell(fx), cy = this.cell(fy);
    let best = dist[cy * W + cx] < 0 ? 1e9 : dist[cy * W + cx], bx = 0, by = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const d = dist[(cy + dy) * W + cx + dx];
      if (d >= 0 && d < best) { best = d; bx = dx; by = dy; }
    }
    if (!bx && !by) { const ax = tx - fx, ay = ty - fy, l = Math.hypot(ax, ay) || 1; return [ax / l, ay / l]; }
    const ax = (cx + bx + 0.5) * TILE - fx, ay = (cy + by + 0.5) * TILE - fy, l = Math.hypot(ax, ay) || 1;
    return [ax / l, ay / l];
  }

  /** Random open floor point with a clear 2x2 area, at least `minDist` from (ax, ay). */
  randomFloor(rng: Rng, ax: number, ay: number, minDist: number): { x: number; y: number } | null {
    const g = this.g;
    for (let tries = 0; tries < 300; tries++) {
      const x = rng.int(1, g.w - 2), y = rng.int(1, g.h - 2);
      if (g.get(x, y) !== T.FLOOR || g.get(x + 1, y) !== T.FLOOR || g.get(x, y + 1) !== T.FLOOR || g.get(x + 1, y + 1) !== T.FLOOR) continue;
      if (g.isWall(x, y - 1) || g.isWall(x + 1, y - 1)) continue; // not tucked under a cliff face
      const px = (x + 1) * TILE, py = (y + 1) * TILE + 4;
      if (Math.hypot(px - ax, py - ay) < minDist) continue;
      return { x: px, y: py };
    }
    return null;
  }
}
