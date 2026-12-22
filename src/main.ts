import './style.css';
import { GRID, MAX_LEVEL, MIN_LEVEL, World } from './world';
import { ITEMS, loadItems } from './items';
import { TOOLS } from './tools';
import { Renderer } from './render';
import { setupInput } from './input';
import { loadWorld, saveWorld } from './storage';
import { sfx } from './sound';

/** ?demo: a couple of random hills and ~55% of tiles planted */
function fillDemo(world: World): void {
  const hills = [0, 1].map(() => ({ x: Math.random() * GRID, y: Math.random() * GRID }));
  for (const t of world.tiles) {
    const d = Math.min(...hills.map((p) => Math.hypot(t.x - p.x, t.y - p.y)));
    t.h = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(3.2 - d * 0.75)));
    if (Math.random() < 0.55) t.item = ITEMS[Math.floor(Math.random() * ITEMS.length)].id;
  }
}

function button(kind: 'item' | 'tool', id: string, url: string, name: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `palette-item ${kind}`;
  btn.dataset[kind] = id;
  btn.innerHTML = `<img src="${url}" alt="" draggable="false"><span>${name}</span>`;
  return btn;
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
  const palette = document.querySelector<HTMLElement>('#palette')!;
  const stage = document.querySelector<HTMLElement>('#stage')!;

  await loadItems();

  const world = new World();
  if (new URLSearchParams(location.search).has('demo')) fillDemo(world);
  else loadWorld(world);
  world.settle();

  for (const tool of TOOLS) palette.appendChild(button('tool', tool.id, tool.url, tool.name));
  const sep = document.createElement('div');
  sep.className = 'palette-sep';
  palette.appendChild(sep);
  for (const item of ITEMS) palette.appendChild(button('item', item.id, item.url, item.name));

  const renderer = new Renderer(canvas, world);
  new ResizeObserver(() => renderer.resize()).observe(stage);
  renderer.resize();

  setupInput({ canvas, palette, world, renderer, onChange: () => saveWorld(world) });

  document.querySelector('#btn-clear')!.addEventListener('click', () => {
    const now = performance.now();
    for (const t of world.tiles) {
      if (t.item) renderer.sparkle(t, now, 4);
      else if (t.h > MIN_LEVEL) renderer.dust(t, now);
    }
    world.clear();
    saveWorld(world);
    sfx.remove();
  });

  const frame = (now: number) => {
    renderer.draw(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<p class="boot-error">Could not start: ${String(err)}</p>`);
});
