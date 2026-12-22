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

/** px the drop point is lifted above a fingertip */
const TOUCH_LIFT = 44;
/** px of movement before a palette touch is read as scroll vs. drag */
const INTENT_PX = 8;
/** ms of press-and-hold on a palette item that picks it up */
const HOLD_MS = 280;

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

  /**
   * Where a drag is "aiming". On touch it's lifted above the fingertip so the
   * finger doesn't cover the tile you're about to drop on.
   */
  function aim(e: PointerEvent): { x: number; y: number } {
    const lift = e.pointerType === 'mouse' ? 0 : TOUCH_LIFT;
    return { x: e.clientX, y: e.clientY - lift };
  }

  function move(e: PointerEvent): void {
    if (pending && e.pointerId === pending.pointerId) {
      resolvePending(e);
      return;
    }
    if (!drag) {
      if (e.pointerType === 'mouse') renderer.hover = renderer.pick(e.clientX, e.clientY);
      return;
    }
    if (e.pointerId !== drag.pointerId) return;
    const p = aim(e);
    const tile = renderer.pick(p.x, p.y);
    const pos = `translate(${p.x}px, ${p.y}px)`;

    if (drag.kind === 'tool') {
      renderer.hover = tile;
      if (tile) applyTool(drag, tile);
      // tool icon floats above the aim point so the tile stays visible
      drag.ghost.style.transform = `${pos} translate(-50%, -110%)`;
      return;
    }

    renderer.preview = tile ? { itemId: drag.itemId, tile } : null;
    renderer.hover = null;
    // free-floating ghost only when not snapped to a tile
    drag.ghost.style.opacity = tile ? '0' : '1';
    drag.ghost.style.transform = `${pos} translate(-50%, -85%)`;
  }

  function end(e: PointerEvent, cancelled: boolean): void {
    if (pending && e.pointerId === pending.pointerId) {
      clearPending(); // a tap or a scroll on the palette, not a drag
      return;
    }
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    const p = aim(e);
    const tileUnder = cancelled ? null : renderer.pick(p.x, p.y);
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

  // ---- palette: drag vs. scroll ----
  // The palette scrolls on small screens. With a mouse a press starts the
  // drag right away. On touch we wait for intent: moving ALONG the palette
  // scrolls it (the browser takes over and sends pointercancel), moving
  // ACROSS it (toward the island) or holding still picks the item up.
  let pending: { pointerId: number; x: number; y: number; btn: HTMLElement; timer: number } | null =
    null;

  function startFromButton(e: PointerEvent, btn: HTMLElement): void {
    if (btn.dataset.item) startItemDrag(e, btn.dataset.item, null);
    else if (btn.dataset.tool) {
      const tool = getTool(btn.dataset.tool);
      if (tool) startToolDrag(e, tool);
    }
  }

  function clearPending(): void {
    if (pending) clearTimeout(pending.timer);
    pending = null;
  }

  function resolvePending(e: PointerEvent): void {
    if (!pending) return;
    const dx = Math.abs(e.clientX - pending.x);
    const dy = Math.abs(e.clientY - pending.y);
    if (Math.max(dx, dy) < INTENT_PX) return;
    const vertical = getComputedStyle(palette).flexDirection.startsWith('column');
    const across = vertical ? dx : dy;
    const along = vertical ? dy : dx;
    const btn = pending.btn;
    clearPending();
    if (across > along) startFromButton(e, btn);
  }

  palette.addEventListener('pointerdown', (e) => {
    if (drag || pending) return;
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-item], [data-tool]');
    if (!btn) return;
    if (e.pointerType === 'mouse') {
      startFromButton(e, btn);
      return;
    }
    const down = e;
    pending = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      btn,
      // press-and-hold also picks it up
      timer: window.setTimeout(() => {
        if (pending && pending.pointerId === down.pointerId) {
          const b = pending.btn;
          clearPending();
          startFromButton(down, b);
        }
      }, HOLD_MS),
    };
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
