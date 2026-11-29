/** Terrain levels, low to high. Out-of-bounds always reads as WALL. */
export const enum T {
  PIT = 0,
  FLOOR = 1,
  WALL = 2,
}

export class Grid {
  readonly cells: Uint8Array;
  constructor(readonly w: number, readonly h: number, fill: T = T.FLOOR) {
    this.cells = new Uint8Array(w * h).fill(fill);
  }
  in(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  get(x: number, y: number): T {
    return this.in(x, y) ? (this.cells[y * this.w + x] as T) : T.WALL;
  }
  set(x: number, y: number, t: T) {
    if (this.in(x, y)) this.cells[y * this.w + x] = t;
  }
  rect(x: number, y: number, w: number, h: number, t: T) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, t);
  }
  isWall(x: number, y: number) {
    return this.get(x, y) === T.WALL;
  }
  isPit(x: number, y: number) {
    return this.get(x, y) === T.PIT;
  }
  /** Bottom row of a wall: the cliff face drawn in front. */
  isFace(x: number, y: number) {
    return this.isWall(x, y) && !this.isWall(x, y + 1);
  }
  /** Top row of a pit: the lip of the floor dropping into it. */
  isPitTop(x: number, y: number) {
    return this.isPit(x, y) && !this.isPit(x, y - 1);
  }
  clone() {
    const g = new Grid(this.w, this.h);
    g.cells.set(this.cells);
    return g;
  }
}
