// Keeps the current world in localStorage so a reload doesn't wipe it while
// testing. Real save/name/QR sharing comes later and will need a backend.

import { MAX_LEVEL, MIN_LEVEL, World } from './world';
import { getItem } from './items';

const KEY = 'wonderfulworlds:world:v1';

type Saved = { tiles: [number, number, number, string | null][] };

export function saveWorld(world: World): void {
  const data: Saved = { tiles: world.tiles.map((t) => [t.x, t.y, t.h, t.item]) };
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage blocked: fine, it's only a convenience */
  }
}

export function loadWorld(world: World): void {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const data = JSON.parse(raw) as Saved;
    for (const [x, y, h, item] of data.tiles) {
      const t = world.get(x, y);
      if (!t) continue;
      t.h = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(h) || MIN_LEVEL));
      t.item = item && getItem(item) ? item : null;
    }
  } catch {
    /* corrupt or blocked: start empty */
  }
}
