// Saved worlds: compact encoding + a gallery.
//
// Storage is on this device (localStorage) for now. Everything that touches
// storage goes through the functions at the bottom, so swapping in a server
// later (for QR / sharing across devices) only changes this file.

import { MAX_LEVEL, MIN_LEVEL, World } from './world';

// ---------------------------------------------------------------------------
// Encoding: one character per tile, 49 chars for a 7x7 world.
// value = (height - 1) * 16 + itemCode, written as a base64url character.
// ITEM_CODES is append-only: never reorder, or old saves change meaning.
// ---------------------------------------------------------------------------

const ITEM_CODES: (string | null)[] = [null, 'stairs', 'tree', 'pine', 'mushroom', 'flowers', 'bush', 'rock'];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const FORMAT = '1';

export function encodeWorld(world: World): string {
  let s = FORMAT;
  for (const t of world.tiles) {
    const code = Math.max(0, ITEM_CODES.indexOf(t.item));
    s += ALPHABET[(t.h - 1) * 16 + code];
  }
  return s;
}

/**
 * Apply an encoded world. With `animate`, the terrain rises from flat and the
 * items pop in as a wave from the back corner.
 */
export function applyWorld(world: World, data: string, animate: boolean): boolean {
  if (data[0] !== FORMAT || data.length !== world.tiles.length + 1) return false;
  const now = performance.now();
  world.tiles.forEach((t, i) => {
    const v = Math.max(0, ALPHABET.indexOf(data[i + 1]));
    t.h = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.floor(v / 16) + 1));
    t.item = ITEM_CODES[v % 16] ?? null;
    if (animate) {
      t.vh = MIN_LEVEL;
      t.vel = 0;
      t.placedAt = now + 250 + (t.x + t.y) * 45;
    } else {
      t.vh = t.h;
      t.vel = 0;
    }
  });
  return true;
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

export const NAME_MAX = 24;
const ADJ = ['Sunny', 'Mossy', 'Sleepy', 'Dreamy', 'Breezy', 'Starry', 'Honey', 'Misty', 'Cosy', 'Bouncy', 'Whispering', 'Little'];
const NOUN = ['Meadow', 'Hollow', 'Grove', 'Hills', 'Garden', 'Glade', 'Nook', 'Valley', 'Isle', 'Woods', 'Hideaway', 'Patch'];

export function suggestName(avoid = ''): string {
  for (let i = 0; i < 10; i++) {
    const n = `${ADJ[Math.floor(Math.random() * ADJ.length)]} ${NOUN[Math.floor(Math.random() * NOUN.length)]}`;
    if (n !== avoid) return n;
  }
  return 'Wonderful World';
}

export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

// ---------------------------------------------------------------------------
// Gallery storage (this device)
// ---------------------------------------------------------------------------

export interface SavedWorld {
  id: string;
  name: string;
  data: string;
  /** small JPEG data URL */
  thumb: string;
  night: boolean;
  created: number;
  updated: number;
}

const GALLERY_KEY = 'wonderfulworlds:gallery:v1';
const CURRENT_KEY = 'wonderfulworlds:current:v1';
const MAX_WORLDS = 60;

function readGallery(): SavedWorld[] {
  try {
    const raw = localStorage.getItem(GALLERY_KEY);
    const list = raw ? (JSON.parse(raw) as SavedWorld[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeGallery(list: SavedWorld[]): boolean {
  try {
    localStorage.setItem(GALLERY_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false; // full or blocked
  }
}

/** newest first */
export function listWorlds(): SavedWorld[] {
  return readGallery().sort((a, b) => b.updated - a.updated);
}

export function getWorld(id: string): SavedWorld | undefined {
  return readGallery().find((w) => w.id === id);
}

/** create (no id) or update (existing id). Returns the saved record, or null if storage failed. */
export function saveWorldRecord(
  rec: Omit<SavedWorld, 'id' | 'created' | 'updated'> & { id?: string | null },
): SavedWorld | null {
  const list = readGallery();
  const now = Date.now();
  const existing = rec.id ? list.find((w) => w.id === rec.id) : undefined;
  let saved: SavedWorld;
  if (existing) {
    Object.assign(existing, { name: rec.name, data: rec.data, thumb: rec.thumb, night: rec.night, updated: now });
    saved = existing;
  } else {
    saved = {
      id: now.toString(36) + Math.random().toString(36).slice(2, 7),
      name: rec.name,
      data: rec.data,
      thumb: rec.thumb,
      night: rec.night,
      created: now,
      updated: now,
    };
    list.push(saved);
  }
  // keep the gallery bounded: drop the oldest if over the cap
  list.sort((a, b) => b.updated - a.updated);
  list.length = Math.min(list.length, MAX_WORLDS);
  return writeGallery(list) ? saved : null;
}

export function deleteWorld(id: string): void {
  writeGallery(readGallery().filter((w) => w.id !== id));
}

/** which saved world (if any) the editor is showing, and its name */
export interface Current {
  id: string | null;
  name: string;
}

export function readCurrent(): Current {
  try {
    const c = JSON.parse(localStorage.getItem(CURRENT_KEY) || 'null') as Current | null;
    if (c && typeof c.name === 'string') return { id: c.id ?? null, name: c.name };
  } catch {
    /* ignore */
  }
  return { id: null, name: '' };
}

export function writeCurrent(c: Current): void {
  try {
    localStorage.setItem(CURRENT_KEY, JSON.stringify(c));
  } catch {
    /* ignore */
  }
}
