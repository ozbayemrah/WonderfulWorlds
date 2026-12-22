import './style.css';
import { World } from './world';
import { ITEMS, loadItems } from './items';
import { Renderer } from './render';
import { setupInput } from './input';
import { loadWorld, saveWorld } from './storage';
import { sfx } from './sound';

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
  const palette = document.querySelector<HTMLElement>('#palette')!;
  const stage = document.querySelector<HTMLElement>('#stage')!;

  await loadItems();

  const world = new World();
  if (new URLSearchParams(location.search).has('demo')) {
    // ?demo: fill ~60% of tiles with random items (for screenshots / showing it off)
    for (const t of world.tiles) {
      if (Math.random() < 0.6) t.item = ITEMS[Math.floor(Math.random() * ITEMS.length)].id;
    }
  } else {
    loadWorld(world);
  }

  for (const item of ITEMS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'palette-item';
    btn.dataset.item = item.id;
    btn.innerHTML = `<img src="${item.url}" alt="" draggable="false"><span>${item.name}</span>`;
    palette.appendChild(btn);
  }

  const renderer = new Renderer(canvas, world);
  new ResizeObserver(() => renderer.resize()).observe(stage);
  renderer.resize();

  setupInput({ canvas, palette, world, renderer, onChange: () => saveWorld(world) });

  document.querySelector('#btn-clear')!.addEventListener('click', () => {
    const now = performance.now();
    for (const t of world.tiles) if (t.item) renderer.sparkle(t, now, 4);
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
