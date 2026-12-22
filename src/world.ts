// World data model: a GRID x GRID field of cube columns.
// Every tile already carries a height `h` (1..MAX_LEVEL) so the planned
// 3-level terrain is a data change later, not a renderer rewrite.

export const GRID = 7;
export const MAX_LEVEL = 3;

export interface Tile {
  x: number;
  y: number;
  h: number;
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
        this.tiles.push({ x, y, h: 1, item: null, placedAt: -Infinity });
      }
    }
    this.drawOrder = [...this.tiles].sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x);
  }

  get(x: number, y: number): Tile | undefined {
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return undefined;
    return this.tiles[y * GRID + x];
  }

  maxHeight(): number {
    return this.tiles.reduce((m, t) => Math.max(m, t.h), 1);
  }

  clear(): void {
    for (const t of this.tiles) t.item = null;
  }
}
