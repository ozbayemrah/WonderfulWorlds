// Drag & drop with Pointer Events (mouse, touch and pen through one path).
//  - drag from the palette onto a tile: place (replaces what was there)
//  - drag a placed item to another tile: move (swaps if occupied)
//  - drag a placed item off the island: remove

import { Tile, World } from './world';
import { getItem } from './items';
import { Renderer } from './render';
import { sfx } from './sound';

interface Drag {
  pointerId: number;
  itemId: string;
  from: Tile | null;
  ghost: HTMLImageElement;
}

export function setupInput(opts: {
  canvas: HTMLCanvasElement;
  palette: HTMLElement;
  world: World;
  renderer: Renderer;
  onChange: () => void;
}): void {
  const { canvas, palette, renderer, onChange } = opts;
  let drag: Drag | null = null;

  function startDrag(e: PointerEvent, itemId: string, from: Tile | null): void {
    const item = getItem(itemId);
    if (!item) return;
    e.preventDefault();
    const ghost = document.createElement('img');
    ghost.src = item.url;
    ghost.className = 'drag-ghost';
    ghost.style.width = `${item.width * renderer.scale}px`;
    document.body.appendChild(ghost);
    drag = { pointerId: e.pointerId, itemId, from, ghost };
    document.body.classList.add('dragging');
    sfx.pick();
    move(e);
  }

  function move(e: PointerEvent): void {
    if (!drag) {
      if (e.pointerType === 'mouse') renderer.hover = renderer.pick(e.clientX, e.clientY);
      return;
    }
    if (e.pointerId !== drag.pointerId) return;
    const tile = renderer.pick(e.clientX, e.clientY);
    renderer.preview = tile ? { itemId: drag.itemId, tile } : null;
    renderer.hover = null;
    // free-floating ghost only when not snapped to a tile
    drag.ghost.style.opacity = tile ? '0' : '1';
    drag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -85%)`;
  }

  function end(e: PointerEvent, cancelled: boolean): void {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { itemId, from, ghost } = drag;
    const tile = cancelled ? null : renderer.pick(e.clientX, e.clientY);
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
    } else if (from && !cancelled) {
      renderer.sparkle(from, now, 6);
      sfx.remove();
    } else if (from && cancelled) {
      from.item = itemId; // interrupted: put it back
    }

    ghost.remove();
    drag = null;
    renderer.preview = null;
    document.body.classList.remove('dragging');
    onChange();
  }

  palette.addEventListener('pointerdown', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-item]');
    if (btn && !drag) startDrag(e, btn.dataset.item!, null);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (drag) return;
    const tile = renderer.pick(e.clientX, e.clientY);
    if (tile?.item) {
      const id = tile.item;
      tile.item = null;
      startDrag(e, id, tile);
    }
  });

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', (e) => end(e, false));
  window.addEventListener('pointercancel', (e) => end(e, true));
  canvas.addEventListener('pointerleave', () => {
    if (!drag) renderer.hover = null;
  });
}
