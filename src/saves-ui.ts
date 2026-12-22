// Save / name / gallery UI. Storage itself lives in worlds.ts.

import { World } from './world';
import { Renderer } from './render';
import { sfx } from './sound';
import { GREYBOX } from './greybox';
import {
  Current,
  SavedWorld,
  applyWorld,
  cleanName,
  deleteWorld,
  encodeWorld,
  getWorld,
  listWorlds,
  readCurrent,
  saveWorldRecord,
  suggestName,
  writeCurrent,
} from './worlds';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

export interface SavesUI {
  /** call after anything changes the island */
  changed(): void;
}

export function setupSaves(opts: {
  world: World;
  renderer: Renderer;
  canvas: HTMLCanvasElement;
  isNight: () => boolean;
  setNight: (on: boolean) => void;
  /** persist the working draft */
  persist: () => void;
  /** ?demo etc.: don't attach to a saved world */
  detached: boolean;
}): SavesUI {
  const { world, renderer, canvas } = opts;
  const emptyCode = encodeWorld(new World());

  let current: Current = opts.detached ? { id: null, name: '' } : readCurrent();
  if (current.id && !getWorld(current.id)) current = { id: null, name: current.name };
  /** encoded state that counts as "saved" (dirty = island differs from it) */
  let savedCode = current.id ? getWorld(current.id)!.data : emptyCode;

  const nameBtn = $<HTMLButtonElement>('#world-name');
  const nameText = nameBtn.querySelector<HTMLElement>('.wn-text')!;
  const saveBtn = $<HTMLButtonElement>('#btn-save');
  const dlgSave = $<HTMLDialogElement>('#dlg-save');
  const formSave = $<HTMLFormElement>('#form-save');
  const input = $<HTMLInputElement>('#name-input');
  const note = $<HTMLElement>('#save-note');
  const dlgGallery = $<HTMLDialogElement>('#dlg-gallery');
  const gallery = $<HTMLElement>('#gallery');
  const toastEl = $<HTMLElement>('#toast');

  // ---------- small helpers ----------

  let toastTimer = 0;
  function toast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  function isDirty(): boolean {
    return encodeWorld(world) !== savedCode;
  }

  function refresh(): void {
    nameText.textContent = current.name || 'Untitled world';
    nameBtn.classList.toggle('untitled', !current.name);
    saveBtn.classList.toggle('dirty', isDirty());
  }

  function setCurrent(c: Current, code: string): void {
    current = c;
    savedCode = code;
    if (!opts.detached) writeCurrent(current);
    refresh();
  }

  /** two-tap confirm for kiosk-safe destructive actions */
  function armed(el: HTMLElement, label: string): boolean {
    if (el.dataset.armed) return true;
    el.dataset.armed = '1';
    el.dataset.label = label;
    el.classList.add('armed');
    setTimeout(() => {
      delete el.dataset.armed;
      el.classList.remove('armed');
    }, 2600);
    return false;
  }

  /** gallery thumbnail: the current canvas over a sky, as a small JPEG */
  function makeThumb(): string {
    const W = 320;
    const H = 220;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, H);
    if (GREYBOX && !opts.isNight()) {
      sky.addColorStop(0, '#f2f2f2');
      sky.addColorStop(1, '#dedede');
    } else if (opts.isNight()) {
      sky.addColorStop(0, '#141a45');
      sky.addColorStop(1, '#4a2f6e');
    } else {
      sky.addColorStop(0, '#bfe6ff');
      sky.addColorStop(1, '#ffe1ef');
    }
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // slight zoom: the canvas keeps headroom above the island
    const s = Math.min(W / canvas.width, H / canvas.height) * 1.12;
    const w = canvas.width * s;
    const h = canvas.height * s;
    g.drawImage(canvas, (W - w) / 2, (H - h) / 2 + 6, w, h);
    return c.toDataURL('image/jpeg', 0.8);
  }

  function celebrate(): void {
    const now = performance.now();
    for (const t of world.tiles) if (t.item && Math.random() < 0.6) renderer.sparkle(t, now, 3);
  }

  // ---------- save / name ----------

  function openSave(): void {
    input.value = current.name || suggestName();
    note.textContent = current.id ? 'Saves over your world with this name' : 'Saved on this device, find it under Worlds';
    dlgSave.showModal();
    input.focus();
    input.select();
    sfx.pick();
  }

  $('#btn-dice').addEventListener('click', () => {
    input.value = suggestName(input.value);
    input.focus();
    sfx.pick();
  });
  $('#btn-save-cancel').addEventListener('click', () => dlgSave.close('cancel'));

  formSave.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = cleanName(input.value) || suggestName();
    const data = encodeWorld(world);
    const rec = saveWorldRecord({ id: current.id, name, data, thumb: makeThumb(), night: opts.isNight() });
    dlgSave.close('save');
    if (!rec) {
      toast('Could not save, storage is full');
      sfx.deny();
      return;
    }
    setCurrent({ id: rec.id, name }, data);
    celebrate();
    sfx.save();
    toast(`Saved “${name}”`);
  });

  saveBtn.addEventListener('click', openSave);
  nameBtn.addEventListener('click', openSave);

  // ---------- gallery ----------

  function when(ts: number): string {
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  function renderGallery(): void {
    const worlds = listWorlds();
    gallery.replaceChildren();

    const fresh = document.createElement('button');
    fresh.type = 'button';
    fresh.className = 'card card-new';
    fresh.innerHTML = '<span class="plus" aria-hidden="true">+</span><span class="card-name">New world</span>';
    fresh.addEventListener('click', () => {
      if (isDirty() && !armed(fresh, 'Tap again: unsaved changes go')) return;
      world.clear();
      opts.persist();
      setCurrent({ id: null, name: '' }, emptyCode);
      dlgGallery.close();
      sfx.open();
      toast('A fresh island!');
    });
    gallery.appendChild(fresh);

    for (const w of worlds) gallery.appendChild(card(w));

    if (!worlds.length) {
      const empty = document.createElement('p');
      empty.className = 'gallery-empty';
      empty.textContent = 'No saved worlds yet. Build something and press Save.';
      gallery.appendChild(empty);
    }
  }

  function card(w: SavedWorld): HTMLElement {
    const el = document.createElement('div');
    el.className = 'card';
    if (w.id === current.id) el.classList.add('is-current');

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'card-open';
    const img = document.createElement('img');
    img.src = w.thumb;
    img.alt = '';
    const name = document.createElement('span');
    name.className = 'card-name';
    name.textContent = w.name; // textContent: names are user input
    const meta = document.createElement('span');
    meta.className = 'card-meta';
    meta.textContent = w.id === current.id ? 'Open now' : when(w.updated);
    open.append(img, name, meta);
    open.addEventListener('click', () => {
      if (w.id !== current.id && isDirty() && !armed(open, 'Tap again: unsaved changes go')) return;
      applyWorld(world, w.data, true);
      opts.setNight(w.night);
      opts.persist();
      setCurrent({ id: w.id, name: w.name }, w.data);
      dlgGallery.close();
      sfx.open();
      toast(`Opened “${w.name}”`);
    });

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'card-del';
    del.setAttribute('aria-label', `Delete ${w.name}`);
    del.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    del.addEventListener('click', () => {
      if (!armed(del, 'Delete?')) return;
      deleteWorld(w.id);
      if (w.id === current.id) setCurrent({ id: null, name: current.name }, emptyCode);
      sfx.remove();
      renderGallery();
    });

    el.append(open, del);
    return el;
  }

  $('#btn-worlds').addEventListener('click', () => {
    renderGallery();
    dlgGallery.showModal();
    sfx.pick();
  });
  $('#btn-gallery-close').addEventListener('click', () => dlgGallery.close());

  // tap on the dimmed backdrop closes either sheet
  for (const d of [dlgSave, dlgGallery]) {
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close('cancel');
    });
  }

  refresh();
  return { changed: refresh };
}
