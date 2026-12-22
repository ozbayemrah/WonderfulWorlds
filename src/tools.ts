// Terrain tools. Same drag mechanic as items, but they "paint": every tile the
// pointer passes during one drag is raised / lowered by one level.

export interface ToolDef {
  id: 'raise' | 'lower';
  name: string;
  dir: 1 | -1;
  svg: string;
  url: string;
}

import { GREYBOX, GREY_SVG } from './greybox';

const INK = '#3b2a1e';

// small isometric grass cube used in both icons; `top` = y of the top face
const cube = (top: number, depth: number) => `
  <path d="M20 ${top + 15} L50 ${top + 30} L50 ${top + 30 + depth} L20 ${top + 15 + depth} Z" fill="#c98e5b"/>
  <path d="M50 ${top + 30} L80 ${top + 15} L80 ${top + 15 + depth} L50 ${top + 30 + depth} Z" fill="#a8703f"/>
  <path d="M20 ${top + 15} L50 ${top + 30} L50 ${top + 36} L20 ${top + 21} Z" fill="#5fb84e"/>
  <path d="M50 ${top + 30} L80 ${top + 15} L80 ${top + 21} L50 ${top + 36} Z" fill="#4c9e3f"/>
  <path d="M50 ${top} L80 ${top + 15} L50 ${top + 30} L20 ${top + 15} Z" fill="#8fd46b"/>
  <path d="M50 ${top} L80 ${top + 15} L80 ${top + 15 + depth} L50 ${top + 30 + depth} L20 ${top + 15 + depth} L20 ${top + 15} Z"
        fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;

const RAW: Omit<ToolDef, 'url'>[] = [
  {
    id: 'raise',
    name: 'Raise',
    dir: 1,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  ${cube(38, 34)}
  <path d="M50 4 L66 22 L56 22 L56 34 L44 34 L44 22 L34 22 Z" fill="#ff7aa8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
</svg>`,
  },
  {
    id: 'lower',
    name: 'Lower',
    dir: -1,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  ${cube(52, 14)}
  <path d="M50 46 L66 28 L56 28 L56 6 L44 6 L44 28 L34 28 Z" fill="#7fb6ff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
</svg>`,
  },
];

export const TOOLS: ToolDef[] = RAW.map((raw) => {
  const r = GREYBOX ? { ...raw, svg: GREY_SVG[raw.id] ?? raw.svg } : raw;
  return { ...r, url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg) };
});

const byId = new Map(TOOLS.map((t) => [t.id as string, t]));
export const getTool = (id: string) => byId.get(id);
