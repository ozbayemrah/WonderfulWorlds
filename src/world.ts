// World data model: a GRID x GRID field of cube columns, each 1..MAX_LEVEL
// levels tall, each holding at most one item on top.

export const GRID = 7;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 3;

export interface Tile {
  x: number;
  y: number;
  /** logical height in levels (MIN_LEVEL..MAX_LEVEL) */
  h: number;
  /** visual height, springs toward `h` so height changes animate */
  vh: number;
  /** spring velocity for `vh` */
  vel: number;
  /** id of the single item placed on top, or null */
  item: string | null;
  /** performance.now() timestamp of the last placement, drives the pop-in animation */
  placedAt: number;
}

export class World {
  readonly tiles: Tile[] = [];
  /** tiles in painter's order: back (top of screen) to front */
  readonly drawOrder: Tile[];

  constructor() {
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        this.tiles.push({ x, y, h: 1, vh: 1, vel: 0, item: null, placedAt: -Infinity });
      }
    }
    // Columns on the same x+y diagonal never overlap, so sorting by x+y is a
    // correct painter's order even with mixed heights.
    this.drawOrder = [...this.tiles].sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x);
  }

  get(x: number, y: number): Tile | undefined {
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return undefined;
    return this.tiles[y * GRID + x];
  }

  /** change a tile's height by +1/-1; false if it's already at the limit */
  step(t: Tile, dir: 1 | -1): boolean {
    const next = t.h + dir;
    if (next < MIN_LEVEL || next > MAX_LEVEL) return false;
    t.h = next;
    return true;
  }

  /**
   * Where stairs on `t` should climb to: the higher neighbour with the
   * smallest step up (ties prefer back neighbours, whose risers face the
   * camera). target null = no higher neighbour.
   */
  stairTarget(t: Tile): { dx: number; dy: number; target: Tile | null } {
    let best: { dx: number; dy: number; target: Tile | null } = { dx: 0, dy: 0, target: null };
    for (const [dx, dy] of [
      [-1, 0],
      [0, -1],
      [1, 0],
      [0, 1],
    ]) {
      const n = this.get(t.x + dx, t.y + dy);
      if (!n || n.h <= t.h) continue;
      if (!best.target || n.h < best.target.h) best = { dx, dy, target: n };
    }
    return best;
  }

  /** snap visuals to logical state (after loading) */
  settle(): void {
    for (const t of this.tiles) {
      t.vh = t.h;
      t.vel = 0;
    }
  }

  clear(): void {
    for (const t of this.tiles) {
      t.item = null;
      t.h = MIN_LEVEL;
    }
  }
}
