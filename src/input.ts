// Drag & drop with Pointer Events (mouse, touch and pen through one path).
//  Items:
//  - palette -> tile: place (replaces what was there)
//  - tile -> tile: move (swaps if occupied)
//  - tile -> off the island: remove
//  Terrain tools (Raise / Lower):
//  - drag across the island: every tile you pass changes by one level

import { Tile, World } from './world';
import { getItem } from './items';
import { getTool, ToolDef } from './tools';
import { Renderer } from './render';
import { sfx } from './sound';
import { poof } from './effects';

interface ItemDrag {
  kind: 'item';
  pointerId: number;
  itemId: string;
  from: Tile | null;
  ghost: HTMLImageElement;
}

interface ToolDrag {
  kind: 'tool';
  pointerId: number;
  tool: ToolDef;
  visited: Set<Tile>;
  ghost: HTMLImageElement;
}

type Drag = ItemDrag | ToolDrag;

export function setupInput(opts: {
  canvas: HTMLCanvasElement;
  palette: HTMLElement;
  world: World;
  renderer: Renderer;
  onChange: () => void;
}): void {
  const { canvas, palette, world, renderer, onChange } = opts;
  let drag: Drag | null = null;

  function makeGhost(url: string, widthPx: number, cls = ''): HTMLImageElement {
    const ghost = document.createElement('img');
    ghost.src = url;
    ghost.className = `drag-ghost ${cls}`;
    ghost.style.width = `${widthPx}px`;
    document.body.appendChild(ghost);
    return ghost;
  }

  function startItemDrag(e: PointerEvent, itemId: string, from: Tile | null): void {
    const item = getItem(itemId);
    if (!item) return;
    e.preventDefault();
    const ghost = makeGhost(item.url, item.width * renderer.scale);
    drag = { kind: 'item', pointerId: e.pointerId, itemId, from, ghost };
    document.body.classList.add('dragging');
    sfx.pick();
    move(e);
  }

  function startToolDrag(e: PointerEvent, tool: ToolDef): void {
    e.preventDefault();
    const ghost = makeGhost(tool.url, 72, 'tool-ghost');
    drag = { kind: 'tool', pointerId: e.pointerId, tool, visited: new Set(), ghost };
    document.body.classList.add('dragging');
    sfx.pick();
    move(e);
  }

  function applyTool(d: ToolDrag, tile: Tile): void {
    if (d.visited.has(tile)) return;
    d.visited.add(tile);
    if (world.step(tile, d.tool.dir)) {
      renderer.dust(tile, performance.now());
      if (d.tool.dir > 0) sfx.raise(tile.h);
      else sfx.lower(tile.h);
    } else {
      sfx.deny();
    }
  }

  function move(e: PointerEvent): void {
    if (!drag) {
      if (e.pointerType === 'mouse') renderer.hover = renderer.pick(e.clientX, e.clientY);
      return;
    }
    if (e.pointerId !== drag.pointerId) return;
    const tile = renderer.pick(e.clientX, e.clientY);
    const pos = `translate(${e.clientX}px, ${e.clientY}px)`;

    if (drag.kind === 'tool') {
      renderer.hover = tile;
      if (tile) applyTool(drag, tile);
      // tool icon floats above the finger so the tile stays visible
      drag.ghost.style.transform = `${pos} translate(-50%, -120%)`;
      return;
    }

    renderer.preview = tile ? { itemId: drag.itemId, tile } : null;
    renderer.hover = null;
    // free-floating ghost only when not snapped to a tile
    drag.ghost.style.opacity = tile ? '0' : '1';
    drag.ghost.style.transform = `${pos} translate(-50%, -85%)`;
  }

  function end(e: PointerEvent, cancelled: boolean): void {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    const tileUnder = cancelled ? null : renderer.pick(e.clientX, e.clientY);
    // item dropped in the air (removed from the island, or never placed): poof!
    if (d.kind === 'item' && !cancelled && !tileUnder) {
      poof(d.ghost);
      sfx.poof();
    } else {
      d.ghost.remove();
    }
    document.body.classList.remove('dragging');
    renderer.preview = null;
    renderer.hover = null;

    if (d.kind === 'item') {
      const { itemId, from } = d;
      const tile = tileUnder;
      const now = performance.now();
      if (tile) {
        if (from && from !== tile) {
          // move; swap with whatever was on the target
          from.item = tile.item;
          if (from.item) from.placedAt = now;
        }
        tile.item = itemId;
        tile.placedAt = now;
        renderer.sparkle(tile, now);
        sfx.place();
      } else if (from && cancelled) {
        from.item = itemId; // interrupted: put it back
      }
    }

    onChange();
  }

  palette.addEventListener('pointerdown', (e) => {
    if (drag) return;
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-item], [data-tool]');
    if (!btn) return;
    if (btn.dataset.item) startItemDrag(e, btn.dataset.item, null);
    else if (btn.dataset.tool) {
      const tool = getTool(btn.dataset.tool);
      if (tool) startToolDrag(e, tool);
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (drag) return;
    const tile = renderer.pick(e.clientX, e.clientY);
    if (tile?.item) {
      const id = tile.item;
      tile.item = null;
      startItemDrag(e, id, tile);
    }
  });

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', (e) => end(e, false));
  window.addEventListener('pointercancel', (e) => end(e, true));
  canvas.addEventListener('pointerleave', () => {
    if (!drag) renderer.hover = null;
  });
}
