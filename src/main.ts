import './style.css';
import { GRID, MAX_LEVEL, MIN_LEVEL, World } from './world';
import { ITEMS, loadItems } from './items';
import { TOOLS } from './tools';
import { Renderer } from './render';
import { setupInput } from './input';
import { loadWorld, saveWorld } from './storage';
import { sfx, startWind, setWind } from './sound';
import { gust } from './wind';
import { setupSaves } from './saves-ui';
import { GREYBOX } from './greybox';

/** ?demo: a couple of random hills and ~55% of tiles planted */
function fillDemo(world: World): void {
  const hills = [0, 1].map(() => ({ x: Math.random() * GRID, y: Math.random() * GRID }));
  for (const t of world.tiles) {
    const d = Math.min(...hills.map((p) => Math.hypot(t.x - p.x, t.y - p.y)));
    t.h = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(3.2 - d * 0.75)));
    if (Math.random() < 0.55) t.item = nature[Math.floor(Math.random() * nature.length)].id;
  }
  // a couple of stairs wherever a tile sits next to a higher one
  const spots = world.tiles.filter((t) => world.stairTarget(t).target).sort(() => Math.random() - 0.5);
  for (const t of spots.slice(0, 2)) t.item = 'stairs';
}

const nature = ITEMS.filter((i) => i.group === 'nature');
const land = ITEMS.filter((i) => i.group === 'land');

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

  document.body.classList.toggle('greybox', GREYBOX);
  await loadItems();

  const world = new World();
  const demo = new URLSearchParams(location.search).has('demo');
  if (demo) fillDemo(world);
  else loadWorld(world);
  world.settle();

  for (const tool of TOOLS) palette.appendChild(button('tool', tool.id, tool.url, tool.name));
  for (const item of land) palette.appendChild(button('item', item.id, item.url, item.name)).classList.add('tool');
  const sep = document.createElement('div');
  sep.className = 'palette-sep';
  palette.appendChild(sep);
  for (const item of nature) palette.appendChild(button('item', item.id, item.url, item.name));

  const renderer = new Renderer(canvas, world);

  // day / night
  const nightBtn = document.querySelector<HTMLButtonElement>('#btn-night')!;
  const setNight = (on: boolean, instant = false) => {
    if (instant) renderer.setNightInstant(on);
    else renderer.night = on;
    document.body.classList.toggle('night', on);
    nightBtn.querySelector('span')!.textContent = on ? 'Day' : 'Night';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', on ? '#141a45' : '#bfe6ff');
    nightBtn.setAttribute('aria-pressed', String(on));
  };
  setNight(new URLSearchParams(location.search).has('night'), true);
  nightBtn.addEventListener('click', () => {
    const on = !renderer.night;
    setNight(on);
    sfx.chime(on);
  });
  new ResizeObserver(() => renderer.resize()).observe(stage);
  renderer.resize();

  const saves = setupSaves({
    world,
    renderer,
    canvas,
    isNight: () => renderer.night,
    setNight: (on) => setNight(on),
    persist: () => saveWorld(world),
    detached: demo,
  });

  setupInput({
    canvas,
    palette,
    world,
    renderer,
    onChange: () => {
      saveWorld(world);
      saves.changed();
    },
  });

  document.querySelector('#btn-clear')!.addEventListener('click', () => {
    const now = performance.now();
    for (const t of world.tiles) {
      if (t.item) renderer.sparkle(t, now, 4);
      else if (t.h > MIN_LEVEL) renderer.dust(t, now);
    }
    world.clear();
    saveWorld(world);
    saves.changed();
    sfx.remove();
  });

  // the wind bed can only start after a user gesture (browser autoplay rules)
  window.addEventListener('pointerdown', startWind, { once: true });
  let lastWind = 0;

  const frame = (now: number) => {
    renderer.draw(now);
    if (now - lastWind > 250) {
      lastWind = now;
      setWind(gust(now));
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<p class="boot-error">Could not start: ${String(err)}</p>`);
});
