// Placeable items. Authored as inline SVG (easy to edit / swap for real art),
// but rasterized ONCE at load into a canvas bitmap. The renderer only ever
// draws bitmaps, so the per-frame cost stays flat no matter how detailed
// the SVG is.

export interface ItemDef {
  id: string;
  name: string;
  svg: string;
  /** on-tile width in world units (a tile top is 100 wide) */
  width: number;
  /** where the item's "feet" are, as a fraction of its height from the top */
  anchorY: number;
  /** gentle idle sway (plants) */
  sway: boolean;
  /** palette group */
  group: 'land' | 'nature';
  /** drawn by the renderer in code (e.g. stairs); the SVG is only the palette icon */
  procedural?: boolean;
  url: string;
  bitmap: HTMLCanvasElement | null;
  aspect: number;
}

import { GREYBOX, GREY_SVG } from './greybox';

const INK = '#3b2a1e';

const RAW: Omit<ItemDef, 'url' | 'bitmap' | 'aspect'>[] = [
  {
    id: 'stairs',
    name: 'Stairs',
    width: 70,
    anchorY: 1,
    sway: false,
    group: 'land',
    procedural: true,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path d="M10 92 L10 70 L30 70 L30 50 L50 50 L50 30 L70 30 L70 10 L90 10 L90 92 Z" fill="#d9a86b" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
  <g fill="#f3d39f"><rect x="11.5" y="71.5" width="17" height="6"/><rect x="31.5" y="51.5" width="17" height="6"/><rect x="51.5" y="31.5" width="17" height="6"/><rect x="71.5" y="11.5" width="17" height="6"/></g>
  <path d="M30 70 L30 92 M50 50 L50 92 M70 30 L70 92" stroke="${INK}" stroke-width="2" opacity=".35"/>
</svg>`,
  },
  {
    id: 'tree',
    name: 'Tree',
    width: 82,
    anchorY: 0.95,
    sway: true,
    group: 'nature',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 130">
  <path d="M44 82 L41 123 Q50 128 59 123 L56 82 Z" fill="#a8703f" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M50 8 C72 8 88 24 86 44 C96 52 94 74 78 80 C72 92 56 94 50 88 C42 94 26 92 22 80 C6 74 4 52 14 44 C12 24 28 8 50 8 Z" fill="#62c45c"/>
  <path d="M10 62 C16 72 24 76 34 76 C42 84 58 84 66 76 C76 76 86 72 91 62 C92 72 86 79 78 80 C72 92 56 94 50 88 C42 94 26 92 22 80 C12 77 8 70 10 62 Z" fill="#43a24a"/>
  <ellipse cx="36" cy="28" rx="13" ry="8" fill="#a8ee8e" opacity=".85"/>
  <path d="M50 8 C72 8 88 24 86 44 C96 52 94 74 78 80 C72 92 56 94 50 88 C42 94 26 92 22 80 C6 74 4 52 14 44 C12 24 28 8 50 8 Z" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="65" cy="50" r="5" fill="#ff6b6b" stroke="${INK}" stroke-width="2"/>
  <circle cx="33" cy="58" r="5" fill="#ff6b6b" stroke="${INK}" stroke-width="2"/>
  <circle cx="55" cy="30" r="4.5" fill="#ff6b6b" stroke="${INK}" stroke-width="2"/>
</svg>`,
  },
  {
    id: 'pine',
    name: 'Pine',
    width: 66,
    anchorY: 0.96,
    sway: true,
    group: 'nature',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150">
  <path d="M44 118 L43 144 Q50 148 57 144 L56 118 Z" fill="#9a6338" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M50 70 L88 118 Q90 124 82 124 L18 124 Q10 124 12 118 Z" fill="#2f9a66" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M50 38 L80 82 Q82 88 75 88 L25 88 Q18 88 20 82 Z" fill="#3aae73" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M50 6 L72 46 Q74 52 67 52 L33 52 Q26 52 28 46 Z" fill="#48c283" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M44 20 L34 44" stroke="#9ff0c4" stroke-width="4" stroke-linecap="round" opacity=".8"/>
  <path d="M40 54 L30 76" stroke="#9ff0c4" stroke-width="4" stroke-linecap="round" opacity=".6"/>
</svg>`,
  },
  {
    id: 'mushroom',
    name: 'Mushroom',
    width: 52,
    anchorY: 0.94,
    sway: false,
    group: 'nature',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path d="M34 50 Q30 78 32 90 Q50 98 68 90 Q70 78 66 50 Z" fill="#fff1d6" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="43" cy="70" r="3.2" fill="${INK}"/>
  <circle cx="57" cy="70" r="3.2" fill="${INK}"/>
  <circle cx="44" cy="69" r="1" fill="#fff"/>
  <circle cx="58" cy="69" r="1" fill="#fff"/>
  <ellipse cx="38" cy="77" rx="4" ry="2.5" fill="#ff9fb0"/>
  <ellipse cx="62" cy="77" rx="4" ry="2.5" fill="#ff9fb0"/>
  <path d="M46 78 Q50 82 54 78" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
  <path d="M8 52 C8 22 30 8 50 8 C70 8 92 22 92 52 Q92 58 84 58 L16 58 Q8 58 8 52 Z" fill="#ff6f61" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="30" cy="34" r="7" fill="#fff"/>
  <circle cx="60" cy="24" r="6" fill="#fff"/>
  <circle cx="74" cy="44" r="5" fill="#fff"/>
  <circle cx="48" cy="46" r="4" fill="#fff"/>
  <path d="M22 26 Q30 16 42 14" fill="none" stroke="#ffc2b8" stroke-width="4" stroke-linecap="round"/>
</svg>`,
  },
  {
    id: 'flowers',
    name: 'Flowers',
    width: 64,
    anchorY: 0.9,
    sway: true,
    group: 'nature',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80">
  <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M30 72 Q28 50 26 40" fill="none"/>
    <path d="M52 74 Q52 46 52 28" fill="none"/>
    <path d="M72 72 Q74 54 78 44" fill="none"/>
    <path d="M40 72 Q30 58 18 60 Q26 72 40 72 Z" fill="#5fc25c"/>
    <path d="M60 72 Q72 60 84 64 Q74 74 60 72 Z" fill="#4fb14f"/>
  </g>
  <g stroke="${INK}" stroke-width="2.5">
    <g fill="#ff9fc4"><circle cx="26" cy="30" r="7"/><circle cx="16" cy="38" r="7"/><circle cx="36" cy="38" r="7"/><circle cx="20" cy="49" r="7"/><circle cx="32" cy="49" r="7"/></g>
    <circle cx="26" cy="41" r="5" fill="#ffd84d"/>
    <g fill="#ffe066"><circle cx="52" cy="14" r="7"/><circle cx="42" cy="22" r="7"/><circle cx="62" cy="22" r="7"/><circle cx="46" cy="33" r="7"/><circle cx="58" cy="33" r="7"/></g>
    <circle cx="52" cy="25" r="5" fill="#ff9a4d"/>
    <g fill="#c7a6ff"><circle cx="78" cy="32" r="6"/><circle cx="70" cy="39" r="6"/><circle cx="86" cy="39" r="6"/><circle cx="73" cy="48" r="6"/><circle cx="83" cy="48" r="6"/></g>
    <circle cx="78" cy="42" r="4.5" fill="#fff6c2"/>
  </g>
</svg>`,
  },
  {
    id: 'bush',
    name: 'Bush',
    width: 68,
    anchorY: 0.9,
    sway: false,
    group: 'nature',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 76">
  <path d="M12 66 C2 62 2 44 14 40 C12 26 28 18 38 24 C44 10 64 10 68 24 C80 18 96 28 90 42 C100 48 98 64 88 66 Z" fill="#58b85a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M10 56 C20 62 40 60 50 54 C60 60 80 62 92 54 C94 62 92 66 88 66 L12 66 C8 64 8 60 10 56 Z" fill="#3f9a45"/>
  <ellipse cx="34" cy="34" rx="9" ry="5" fill="#a8ee8e" opacity=".8"/>
  <g stroke="${INK}" stroke-width="2" fill="#5b8cff"><circle cx="30" cy="50" r="4.5"/><circle cx="58" cy="38" r="4.5"/><circle cx="72" cy="52" r="4.5"/><circle cx="48" cy="54" r="4"/></g>
</svg>`,
  },
  {
    id: 'rock',
    name: 'Rock',
    width: 54,
    anchorY: 0.9,
    sway: false,
    group: 'nature',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 70">
  <path d="M10 60 C4 46 14 28 30 22 C40 8 66 8 76 22 C92 28 98 48 90 60 Z" fill="#b9b3d6" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M12 52 C30 58 70 58 90 50 C92 54 92 58 90 60 L10 60 C9 57 10 54 12 52 Z" fill="#8f88b8"/>
  <path d="M36 22 Q46 16 58 18" fill="none" stroke="#e8e4fb" stroke-width="5" stroke-linecap="round"/>
  <path d="M60 14 C70 12 80 20 78 26 C70 24 64 22 60 14 Z" fill="#6cc36a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
</svg>`,
  },
];

/** Bitmap width in px. Big enough to stay crisp on a 4K kiosk at full zoom. */
const RASTER_W = 320;

export const ITEMS: ItemDef[] = RAW.map((raw) => {
  // greybox: plain shape instead of the art, and no wind sway
  const r = GREYBOX ? { ...raw, svg: GREY_SVG[raw.id] ?? raw.svg, sway: false } : raw;
  return {
  ...r,
  url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg),
  bitmap: null,
  aspect: 1,
  };
});

const byId = new Map(ITEMS.map((i) => [i.id, i]));
export const getItem = (id: string) => byId.get(id);

function rasterize(item: ItemDef): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const vb = item.svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
      const vw = vb ? +vb[1] : img.width;
      const vh = vb ? +vb[2] : img.height;
      item.aspect = vh / vw;
      const c = document.createElement('canvas');
      c.width = RASTER_W;
      c.height = Math.round(RASTER_W * item.aspect);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      item.bitmap = c;
      resolve();
    };
    img.onerror = () => reject(new Error(`could not load item "${item.id}"`));
    img.src = item.url;
  });
}

export const loadItems = () => Promise.all(ITEMS.map(rasterize));
