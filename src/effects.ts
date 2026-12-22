// Screen-space (DOM) effects. Used where a drop can land anywhere on screen,
// including over the palette/header where the canvas doesn't reach.

import { GREYBOX } from './greybox';

const SPARK_COLORS = GREYBOX ? ['#ffffff', '#bdbdbd', '#8a8a8a'] : ['#ffe066', '#ff9fc4', '#9ff0c4', '#c7a6ff', '#7fb6ff'];

/**
 * "Poof": the dragged ghost swells and vanishes, a ring of cloud puffs and
 * sparkles bursts from where it was.
 */
export function poof(ghost: HTMLElement): void {
  const r = ghost.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const size = Math.max(40, Math.min(r.width, 140));

  ghost.style.opacity = '1';
  ghost.classList.add('popping');
  const done = () => ghost.remove();
  ghost.addEventListener('animationend', done, { once: true });
  setTimeout(done, 600); // fallback if animations are disabled

  const root = document.createElement('div');
  root.className = 'poof';
  root.style.left = `${x}px`;
  root.style.top = `${y}px`;

  const puffs = 9;
  for (let i = 0; i < puffs; i++) {
    const a = (i / puffs) * Math.PI * 2 + Math.random() * 0.5;
    const dist = size * (0.45 + Math.random() * 0.3);
    const p = document.createElement('span');
    p.className = 'puff';
    p.style.setProperty('--dx', `${Math.cos(a) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(a) * dist}px`);
    p.style.setProperty('--s', `${size * (0.22 + Math.random() * 0.14)}px`);
    p.style.animationDelay = `${Math.random() * 40}ms`;
    root.appendChild(p);
  }

  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    const dist = size * (0.6 + Math.random() * 0.5);
    const s = document.createElement('span');
    s.className = 'spark';
    s.style.setProperty('--dx', `${Math.cos(a) * dist}px`);
    s.style.setProperty('--dy', `${Math.sin(a) * dist - 10}px`);
    s.style.setProperty('--c', SPARK_COLORS[i % SPARK_COLORS.length]);
    s.style.animationDelay = `${30 + Math.random() * 60}ms`;
    root.appendChild(s);
  }

  document.body.appendChild(root);
  setTimeout(() => root.remove(), 1000);
}
