// Isometric Canvas 2D renderer.
// World units: a tile's top face is TILE_W x TILE_H (2:1 diamond), each cube
// level is CUBE_D tall. Everything is drawn in world units under one canvas
// transform, so fitting to any kiosk screen is a single scale.

import { GRID, MAX_LEVEL, Tile, World } from './world';
import { getItem } from './items';
import { Ambient } from './ambient';
import { wind } from './wind';
import { GREY, GREYBOX } from './greybox';

interface Blade {
  /** base offset from the tile's top centre */
  dx: number;
  dy: number;
  h: number;
  w: number;
  color: number;
  seed: number;
}

// lush layered greens, dark to sunlit (drawn in this order)
const GRASS = ['#357f35', '#4f9e40', '#7dc152', '#c2e47e'];
const BLADES_PER_TILE = 46;

export const TILE_W = 100;
export const TILE_H = 50;
/** height of one level. ~= the projected length of a tile edge, so blocks read as true 1x1x1 cubes */
export const CUBE_D = 56;
/** texture resolution: each block face is PIXELS x PIXELS "pixels" */
const PIXELS = 6;
/** corner radius of the rounded block tops (world units) */
const ROUND = 13;
const HW = TILE_W / 2;
const HH = TILE_H / 2;
/** room above the back row for tall items */
const HEADROOM = 150;
const PAD = 24;

const POP_MS = 420;

/** view rotation limits. Beyond ±45° the draw order and visible faces would change, so stay well inside. */
export const MAX_ROT = Math.PI / 6; // 30°
export const ROT_STEP = Math.PI / 12; // 15°
const CENTER = (GRID - 1) / 2;

export interface Preview {
  itemId: string;
  tile: Tile;
}

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  color: string;
  size: number;
}

const SPARKLE_COLORS = GREYBOX ? ['#ffffff', '#bdbdbd', '#8a8a8a'] : ['#ffe066', '#ff9fc4', '#9ff0c4', '#ffffff', '#c7a6ff'];
const DUST_COLORS = GREYBOX ? ['#d0d0d0', '#a0a0a0', '#ffffff'] : ['#e7c9a1', '#d9b07f', '#a8e08a', '#ffffff'];

// side-face colours per earth layer, top layer first: [lit left, shaded right]
const STRATA: [string, string][] = [
  ['#c98e5b', '#a8703f'],
  ['#b9814f', '#966135'],
  ['#a7744a', '#85552f'],
];

/** cheap deterministic hash so each tile keeps the same grass details */
function rand(x: number, y: number, n: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

function easeOutBack(t: number): number {
  const c1 = 2.2;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  scale = 1;
  private ox = 0;
  private oy = 0;

  hover: Tile | null = null;
  preview: Preview | null = null;
  private sparkles: Sparkle[] = [];
  private last = 0;
  private ambient: Ambient;
  private blades = new Map<Tile, Blade[]>();

  /** view rotation around the island centre (radians); `angle` eases toward `targetAngle` */
  targetAngle = 0;
  private angle = 0;
  private cos = 1;
  private sin = 0;
  /** tiles sorted back to front for the current angle */
  private order: Tile[];

  /** day/night target; `nightness` eases toward it (0 = day, 1 = night) */
  night = false;
  private nightness = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private world: World,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.ambient = new Ambient(world, (t) => this.topCenter(t));
    for (const t of world.tiles) this.blades.set(t, makeBlades(t));
    this.order = [...world.drawOrder];
  }

  /** turn the view one step; returns false at the limit */
  rotate(dir: 1 | -1): boolean {
    const next = Math.max(-MAX_ROT, Math.min(MAX_ROT, this.targetAngle + dir * ROT_STEP));
    if (Math.abs(next - this.targetAngle) < 1e-6) return false;
    this.targetAngle = next;
    return true;
  }

  private setAngle(a: number): void {
    this.angle = a;
    this.cos = Math.cos(a);
    this.sin = Math.sin(a);
    // painter's order: depth along the view direction (both weights stay > 0 while |a| < 45°)
    const wx = this.cos + this.sin;
    const wy = this.cos - this.sin;
    this.order.sort((p, q) => wx * p.x + wy * p.y - (wx * q.x + wy * q.y) || p.x - q.x);
  }

  /** jump straight to day/night without the fade (initial load) */
  setNightInstant(on: boolean): void {
    this.night = on;
    this.nightness = on ? 1 : 0;
  }

  resize(): void {
    const box = this.canvas.parentElement!.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(box.width * this.dpr);
    this.canvas.height = Math.round(box.height * this.dpr);
    this.canvas.style.width = `${box.width}px`;
    this.canvas.style.height = `${box.height}px`;

    // fit for the tallest possible terrain so the island never rescales mid-build
    const maxH = MAX_LEVEL;
    // ...and for every view angle, so rotating never rescales either
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const a of [-MAX_ROT, -MAX_ROT / 2, 0, MAX_ROT / 2, MAX_ROT]) {
      for (const [gx, gy] of [[-0.5, -0.5], [GRID - 0.5, -0.5], [-0.5, GRID - 0.5], [GRID - 0.5, GRID - 0.5]]) {
        const [x, y] = project(gx, gy, 0, Math.cos(a), Math.sin(a));
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y - maxH * CUBE_D - HEADROOM);
        maxY = Math.max(maxY, y + 30); // + island shadow
      }
    }
    // tighter margin on phones so the island uses the screen
    const pad = Math.min(PAD, Math.min(box.width, box.height) * 0.03);
    const sw = (box.width - pad * 2) / (maxX - minX);
    const sh = (box.height - pad * 2) / (maxY - minY);
    this.scale = Math.max(0.1, Math.min(sw, sh));
    this.ox = box.width / 2 - ((minX + maxX) / 2) * this.scale;
    this.oy = box.height / 2 - ((minY + maxY) / 2) * this.scale;
  }

  /** centre of a tile's top face, in world units */
  topCenter(t: Tile): { x: number; y: number } {
    const [x, y] = this.P(t.x, t.y, t.vh);
    return { x, y };
  }

  /**
   * Which tile is under a client point. Tests the whole visible column
   * (top + sides), front to back, so touches are forgiving.
   */
  pick(clientX: number, clientY: number): Tile | null {
    const r = this.canvas.getBoundingClientRect();
    const px = (clientX - r.left - this.ox) / this.scale;
    const py = (clientY - r.top - this.oy) / this.scale;
    const order = this.order;
    for (let i = order.length - 1; i >= 0; i--) {
      const t = order[i];
      // outline of the column (top + both visible sides) is this hexagon
      const x0 = t.x - 0.5, x1 = t.x + 0.5, y0 = t.y - 0.5, y1 = t.y + 0.5;
      const hex = [
        this.P(x0, y0, t.vh), this.P(x1, y0, t.vh), this.P(x1, y0, 0),
        this.P(x1, y1, 0), this.P(x0, y1, 0), this.P(x0, y1, t.vh),
      ];
      if (inPoly(px, py, hex)) return t;
    }
    return null;
  }

  /** earthy puff for terrain changes */
  dust(t: Tile, now: number): void {
    this.sparkle(t, now, 7, DUST_COLORS);
  }

  sparkle(t: Tile, now: number, count = 9, colors = SPARKLE_COLORS): void {
    const c = this.topCenter(t);
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = 0.06 + Math.random() * 0.09;
      this.sparkles.push({
        x: c.x + (Math.random() - 0.5) * 30,
        y: c.y - 10,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        born: now,
        life: 500 + Math.random() * 300,
        color: colors[i % colors.length],
        size: 3 + Math.random() * 4,
      });
    }
  }

  /** springy height animation, frame-rate independent (f = frames at 60 fps) */
  private animateHeights(f: number): void {
    for (const t of this.world.tiles) {
      const d = t.h - t.vh;
      if (Math.abs(d) < 0.001 && Math.abs(t.vel) < 0.001) {
        t.vh = t.h;
        t.vel = 0;
        continue;
      }
      t.vel += d * 0.16 * f;
      t.vel *= Math.pow(0.7, f);
      t.vh += t.vel * f;
    }
  }

  draw(now: number): void {
    const f = Math.min(3, this.last ? (now - this.last) / 16.67 : 1);
    this.last = now;
    this.animateHeights(f);
    if (Math.abs(this.targetAngle - this.angle) > 1e-4) {
      const d = this.targetAngle - this.angle;
      this.setAngle(Math.abs(d) < 0.002 ? this.targetAngle : this.angle + d * (1 - Math.pow(1 - 0.14, f)));
    }
    this.nightness += ((this.night ? 1 : 0) - this.nightness) * (1 - Math.pow(1 - 0.05, f));
    const n = this.nightness;
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(
      this.dpr * this.scale,
      0,
      0,
      this.dpr * this.scale,
      this.dpr * this.ox,
      this.dpr * this.oy,
    );

    this.drawIslandShadow();

    if (GREYBOX) {
      this.drawGreybox(now);
      if (n > 0.005) this.drawNight(now, n);
      return;
    }

    for (const t of this.order) {
      this.drawCube(t);
      const grassy = t.item !== 'stairs';
      if (grassy) this.drawGrass(t, now, false);
      if (t === this.hover || t === this.preview?.tile) this.drawHighlight(t);
      this.drawTileItem(t, now);
      // front blades in front of the item, so things stand *in* the grass
      if (grassy) this.drawGrass(t, now, true);
    }

    this.ambient.update(now, f, n);
    this.ambient.drawBees(ctx, now);
    this.ambient.drawAir(ctx, now);
    this.drawSparkles(now);

    if (n > 0.005) this.drawNight(now, n);
  }

  /** moonlight tint over everything drawn so far, then the night lights */
  private drawNight(now: number, n: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // source-atop: only darkens pixels that exist, the CSS sky stays visible
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(30, 34, 96, ${0.55 * n})`;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();

    if (GREYBOX) return; // no glows or bugs in greybox

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // glowing mushrooms
    for (const t of this.world.tiles) {
      if (t.item !== 'mushroom') continue;
      const c = this.topCenter(t);
      const pulse = 0.75 + 0.25 * Math.sin(now * 0.002 + t.x * 1.3 + t.y);
      const r = 46;
      const g = ctx.createRadialGradient(c.x, c.y - 22, 0, c.x, c.y - 22, r);
      g.addColorStop(0, `rgba(255, 120, 150, ${0.42 * n * pulse})`);
      g.addColorStop(1, 'rgba(255, 120, 150, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y - 22, r, 0, Math.PI * 2);
      ctx.fill();
    }
    this.ambient.drawBugs(ctx, now, n);
    ctx.restore();
  }

  private drawIslandShadow(): void {
    const { ctx } = this;
    const cx = 0;
    const cy = (GRID - 1) * TILE_H * 0.5 + 40;
    const rx = GRID * HW * 1.05;
    const ry = GRID * HH * 1.05;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
    const sh = GREYBOX ? '0, 0, 0' : '80, 60, 120';
    g.addColorStop(0, `rgba(${sh}, 0.18)`);
    g.addColorStop(1, `rgba(${sh}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCube(t: Tile): void {
    const { ctx } = this;
    const c = this.topCenter(t);
    const d = t.vh * CUBE_D;
    const N = PIXELS;
    const cell = CUBE_D / N; // one "pixel" row on a side face

    // everything for this column is clipped to a soft, rounded silhouette
    ctx.save();
    this.silhouettePath(c, d);
    ctx.clip();

    // ---- side faces: one 1x1x1 block per level (top block first) ----
    const blocks = Math.ceil(t.vh - 0.001);
    for (let l = 0; l < blocks; l++) {
      const y0 = l * CUBE_D;
      const y1 = Math.min(d, (l + 1) * CUBE_D);
      const rows = Math.round(((y1 - y0) / CUBE_D) * N); // visible pixel rows (partial while animating)
      const [lit, shade] = STRATA[Math.min(l, STRATA.length - 1)];
      ctx.fillStyle = lit;
      poly(ctx, c.x - HW, c.y + y0, c.x, c.y + HH + y0, c.x, c.y + HH + y1, c.x - HW, c.y + y1);
      ctx.fill();
      ctx.fillStyle = shade;
      poly(ctx, c.x, c.y + HH + y0, c.x + HW, c.y + y0, c.x + HW, c.y + y1, c.x, c.y + HH + y1);
      ctx.fill();

      // blocky earth texture: a scatter of lighter/darker pixels on both faces
      for (let side = 0; side < 2; side++) {
        const ox = side === 0 ? c.x - HW : c.x;
        const oy = side === 0 ? c.y + y0 : c.y + HH + y0;
        const eux = HW / N;
        const euy = (side === 0 ? HH : -HH) / N;
        for (let k = 0; k < 9; k++) {
          const i = Math.floor(rand(t.x * 7 + l, t.y * 3 + side, k) * N);
          const j = Math.floor(rand(t.y * 5 + l, t.x * 11 + side, k + 50) * N);
          if (l === 0 && j < 2) continue; // leave room for the grass lip
          if (j >= rows) continue;
          ctx.fillStyle = k % 3 === 0 ? 'rgba(255, 228, 185, 0.2)' : 'rgba(70, 38, 18, 0.2)';
          const px = ox + eux * i;
          const py = oy + euy * i + cell * j;
          poly(ctx, px, py, px + eux, py + euy, px + eux, py + euy + cell, px, py + cell);
          ctx.fill();
        }
      }
    }

    // ---- grass lip: one pixel row with jagged pixel drips, top block only ----
    for (let side = 0; side < 2; side++) {
      const ox = side === 0 ? c.x - HW : c.x;
      const oy = side === 0 ? c.y : c.y + HH;
      const eux = HW / N;
      const euy = (side === 0 ? HH : -HH) / N;
      ctx.fillStyle = side === 0 ? '#5fb84e' : '#4c9e3f';
      for (let i = 0; i < N; i++) {
        const drip = rand(t.x * 13 + side, t.y * 17, i) < 0.45 ? 1 : 0;
        const h = Math.min(d, cell * (1 + drip));
        const px = ox + eux * i;
        const py = oy + euy * i;
        poly(ctx, px, py, px + eux, py + euy, px + eux, py + euy + h, px, py + h);
        ctx.fill();
      }
    }

    // ---- block seams + chunky edges ----
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(60, 34, 18, 0.4)';
    ctx.lineWidth = 2;
    for (let l = 1; l < t.vh - 0.05; l++) {
      const yy = l * CUBE_D;
      ctx.beginPath();
      ctx.moveTo(c.x - HW, c.y + yy);
      ctx.lineTo(c.x, c.y + HH + yy);
      ctx.lineTo(c.x + HW, c.y + yy);
      ctx.stroke();
    }
    // front vertical edge catches a little light
    ctx.strokeStyle = 'rgba(255, 240, 215, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + HH + cell);
    ctx.lineTo(c.x, c.y + HH + d - 2);
    ctx.stroke();

    // ---- top face: rounded, softly shaded cushion of grass ----
    const even = (t.x + t.y) % 2 === 0;
    const topGrad = ctx.createLinearGradient(c.x, c.y - HH, c.x, c.y + HH);
    topGrad.addColorStop(0, even ? '#a3df7c' : '#9ad974');
    topGrad.addColorStop(1, even ? '#80c85f' : '#78c159');
    ctx.fillStyle = topGrad;
    this.topPath(c);
    ctx.fill();
    ctx.save();
    this.topPath(c);
    ctx.clip();
    {
      // top-face axes from the left corner: u -> back corner, v -> front corner
      const ox = c.x - HW;
      const oy = c.y;
      const ux = HW / N;
      const uy = -HH / N;
      const vx = HW / N;
      const vy = HH / N;
      for (let k = 0; k < 10; k++) {
        const i = Math.floor(rand(t.x * 3, t.y * 7, k + 90) * N);
        const j = Math.floor(rand(t.y * 3, t.x * 7, k + 130) * N);
        ctx.fillStyle = k % 2 === 0 ? '#a2e07f' : '#74bd56';
        const px = ox + ux * i + vx * j;
        const py = oy + uy * i + vy * j;
        poly(ctx, px, py, px + ux, py + uy, px + ux + vx, py + uy + vy, px + vx, py + vy);
        ctx.fill();
      }
    }
    // soft inner glow along the rim of the cushion (clipped to the top)
    this.topPath(c);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore(); // top clip

    // top/side crease
    this.topPath(c);
    ctx.strokeStyle = 'rgba(55, 35, 20, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore(); // silhouette clip

    // outline of the whole column
    this.silhouettePath(c, d);
    ctx.strokeStyle = 'rgba(55, 35, 20, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /** rounded top diamond of a column */
  private topPath(c: { x: number; y: number }): void {
    roundedPoly(this.ctx, [
      [c.x, c.y - HH, ROUND],
      [c.x + HW, c.y, ROUND * 0.7],
      [c.x, c.y + HH, ROUND],
      [c.x - HW, c.y, ROUND * 0.7],
    ]);
  }

  /** outer outline of a column: rounded top corners, gently rounded base */
  private silhouettePath(c: { x: number; y: number }, d: number): void {
    roundedPoly(this.ctx, [
      [c.x, c.y - HH, ROUND],
      [c.x + HW, c.y, ROUND * 0.7],
      [c.x + HW, c.y + d, 4],
      [c.x, c.y + HH + d, 5],
      [c.x - HW, c.y + d, 4],
      [c.x - HW, c.y, ROUND * 0.7],
    ]);
  }

  /**
   * Tapered grass blades bending with the wind. Batched into one fill per
   * colour per pass, so ~30 blades x 49 tiles stays cheap.
   */
  private drawGrass(t: Tile, now: number, front: boolean): void {
    const { ctx } = this;
    const c = this.topCenter(t);
    const lean = wind(c.x, c.y, now);
    const blades = this.blades.get(t)!;
    for (let ci = 0; ci < GRASS.length; ci++) {
      ctx.beginPath();
      for (const b of blades) {
        if (b.color !== ci || b.dy > HH * 0.18 !== front) continue;
        const bx = c.x + b.dx;
        const by = c.y + b.dy;
        const flutter = Math.sin(now * 0.006 + b.seed) * 0.12;
        const off = (lean + flutter) * b.h * 0.9;
        const tipX = bx + off;
        const tipY = by - b.h + Math.abs(off) * 0.35;
        const cx = bx + off * 0.25;
        const cy = by - b.h * 0.55;
        ctx.moveTo(bx - b.w, by);
        ctx.quadraticCurveTo(cx - b.w * 0.4, cy, tipX, tipY);
        ctx.quadraticCurveTo(cx + b.w * 0.4, cy, bx + b.w, by);
        ctx.closePath();
      }
      ctx.fillStyle = GRASS[ci];
      ctx.fill();
    }
  }

  private drawHighlight(t: Tile): void {
    const { ctx } = this;
    const c = this.topCenter(t);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    if (GREYBOX) {
      const q = [this.P(t.x - 0.5, t.y - 0.5, t.vh), this.P(t.x + 0.5, t.y - 0.5, t.vh), this.P(t.x + 0.5, t.y + 0.5, t.vh), this.P(t.x - 0.5, t.y + 0.5, t.vh)];
      ctx.beginPath();
      q.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    } else this.topPath(c);
    ctx.fill();
    ctx.strokeStyle = GREYBOX ? '#222222' : '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawTileItem(t: Tile, now: number): void {
    const p = this.preview;
    if (p && p.tile === t) {
      // existing item gets faded to show it will be swapped/replaced
      if (t.item) this.drawItem(t, t.item, now, 0.25, false);
      this.drawItem(t, p.itemId, now, 0.65, true);
      return;
    }
    if (t.item) this.drawItem(t, t.item, now, 1, false);
  }

  private drawItem(t: Tile, id: string, now: number, alpha: number, ghost: boolean): void {
    const item = getItem(id);
    if (!item) return;
    if (item.procedural) {
      this.drawStairs(t, alpha);
      return;
    }
    if (!item.bitmap) return;
    const { ctx } = this;
    const c = this.topCenter(t);
    const w = item.width;
    const h = w * item.aspect;
    const baseY = c.y + HH * 0.15;

    // contact shadow
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = GREYBOX ? 'rgba(0, 0, 0, 0.18)' : 'rgba(40, 70, 30, 0.28)';
    ctx.beginPath();
    ctx.ellipse(c.x, baseY, w * 0.36, w * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // pop-in + idle sway, both around the item's feet
    const age = now - t.placedAt;
    const pop = ghost ? 1 : age < POP_MS ? easeOutBack(Math.max(0, age / POP_MS)) : 1;
    // plants lean with the same wind as the grass, plus a little life of their own
    const sway =
      item.sway && !ghost
        ? (wind(c.x, c.y, now) - 0.4) * 0.09 + Math.sin(now / 700 + t.x * 1.7 + t.y * 2.3) * 0.012
        : 0;
    const bob = ghost ? Math.sin(now / 160) * 3 - 6 : 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(c.x, baseY + bob);
    ctx.rotate(sway);
    ctx.scale(pop, pop);
    ctx.drawImage(item.bitmap, -w / 2, -h * item.anchorY, w, h);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /**
   * Greybox frame: flat grey cubes (one outlined block per level), items as
   * grey shapes, and every placed item's name on top so a test session can
   * read the island at a glance.
   */
  private drawGreybox(now: number): void {
    const { ctx } = this;
    for (const t of this.order) {
      this.box(t.x - 0.5, t.x + 0.5, t.y - 0.5, t.y + 0.5, 0, t.vh, [GREY.top, GREY.left, GREY.right]);
      // seams between stacked levels
      ctx.strokeStyle = GREY.edge;
      ctx.lineWidth = 1;
      for (let l = 1; l < t.vh - 0.02; l++) {
        const a = this.P(t.x - 0.5, t.y + 0.5, l);
        const b = this.P(t.x + 0.5, t.y + 0.5, l);
        const e = this.P(t.x + 0.5, t.y - 0.5, l);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.lineTo(e[0], e[1]);
        ctx.stroke();
      }
      if (t === this.hover || t === this.preview?.tile) this.drawHighlight(t);
      this.drawTileItem(t, now);
    }
    this.drawSparkles(now);

    // names last, so no block in front can hide them
    ctx.font = '600 13px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of this.order) {
      const id = this.preview?.tile === t ? this.preview.itemId : t.item;
      const item = id ? getItem(id) : null;
      if (!item) continue;
      const c = this.topCenter(t);
      const y = c.y + HH * 0.2;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeText(item.name, c.x, y);
      ctx.fillStyle = GREY.label;
      ctx.fillText(item.name, c.x, y);
    }
  }

  /** grid point (tile centres at integer x,y; z in levels) -> world units */
  private P(gx: number, gy: number, gz: number): [number, number] {
    return project(gx, gy, gz, this.cos, this.sin);
  }

  /** axis-aligned box in grid space; draws its three camera-facing faces */
  private box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    [top, left, right]: [string, string, string],
  ): void {
    const { ctx } = this;
    const faces: [string, [number, number][]][] = [
      [left, [this.P(x0, y1, z1), this.P(x1, y1, z1), this.P(x1, y1, z0), this.P(x0, y1, z0)]],
      [right, [this.P(x1, y0, z1), this.P(x1, y1, z1), this.P(x1, y1, z0), this.P(x1, y0, z0)]],
      [top, [this.P(x0, y0, z1), this.P(x1, y0, z1), this.P(x1, y1, z1), this.P(x0, y1, z1)]],
    ];
    ctx.strokeStyle = GREYBOX ? GREY.edge : 'rgba(59, 42, 30, 0.55)';
    ctx.lineWidth = GREYBOX ? 1.5 : 1.3;
    ctx.lineJoin = 'round';
    for (const [color, pts] of faces) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.stroke();
    }
  }

  /**
   * Wooden stairs that climb from this tile up to its higher neighbour
   * (re-evaluated every frame, so they re-aim when terrain changes).
   * No higher neighbour: a small wooden platform.
   */
  private drawStairs(t: Tile, alpha: number): void {
    const { ctx } = this;
    const WOOD: [string, string, string] = GREYBOX
      ? ['#eeeeee', '#c4c4c4', '#a6a6a6'] // lighter than the cubes so stairs stand out
      : ['#f3d39f', '#d9a86b', '#b5844f'];
    const base = t.vh;
    const { dx, dy, target } = this.world.stairTarget(t);
    ctx.globalAlpha = alpha;

    if (!target) {
      const s = 0.3;
      this.box(t.x - s, t.x + s, t.y - s, t.y + s, base, base + 0.2, WOOD);
      ctx.globalAlpha = 1;
      return;
    }

    const rise = Math.max(0.05, target.vh - base);
    const n = 4;
    const inset = 0.14;
    const steps: [number, number, number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      // a0..a1: slice along the climb axis, -0.5 = far edge, +0.5 = edge touching the target
      const a0 = -0.5 + i / n;
      const a1 = -0.5 + (i + 1) / n;
      const z1 = base + (rise * (i + 1)) / n;
      let x0: number, x1: number, y0: number, y1: number;
      if (dx !== 0) {
        [x0, x1] = dx > 0 ? [t.x + a0, t.x + a1] : [t.x - a1, t.x - a0];
        [y0, y1] = [t.y - 0.5 + inset, t.y + 0.5 - inset];
      } else {
        [y0, y1] = dy > 0 ? [t.y + a0, t.y + a1] : [t.y - a1, t.y - a0];
        [x0, x1] = [t.x - 0.5 + inset, t.x + 0.5 - inset];
      }
      steps.push([x0, x1, y0, y1, z1]);
    }
    // painter's order inside the tile: back to front
    const wx = this.cos + this.sin;
    const wy = this.cos - this.sin;
    steps.sort((a, b) => wx * (a[0] + a[1]) + wy * (a[2] + a[3]) - (wx * (b[0] + b[1]) + wy * (b[2] + b[3])));
    for (const [x0, x1, y0, y1, z1] of steps) this.box(x0, x1, y0, y1, base, z1, WOOD);
    ctx.globalAlpha = 1;
  }

  private drawSparkles(now: number): void {
    const { ctx } = this;
    this.sparkles = this.sparkles.filter((s) => now - s.born < s.life);
    for (const s of this.sparkles) {
      const age = now - s.born;
      const k = age / s.life;
      const x = s.x + s.vx * age;
      const y = s.y + s.vy * age + 0.00012 * age * age;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = s.color;
      star(ctx, x, y, s.size * (1 - k * 0.5));
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/** deterministic tuft layout for one tile, scattered over the top diamond */
function makeBlades(t: Tile): Blade[] {
  const out: Blade[] = [];
  for (let i = 0; i < BLADES_PER_TILE; i++) {
    const u = 0.06 + rand(t.x, t.y, i + 200) * 0.88;
    const v = 0.06 + rand(t.y, t.x, i + 300) * 0.88;
    const r = rand(t.x + i, t.y, 400);
    out.push({
      dx: (u - v) * HW,
      dy: (u + v - 1) * HH,
      h: 10 + r * 12,
      w: 0.6 + rand(t.x, t.y + i, 500) * 0.6, // fine, delicate blades
      // mostly mid greens, a few dark roots and sunlit tips
      color: r < 0.2 ? 0 : r < 0.6 ? 1 : r < 0.88 ? 2 : 3,
      seed: rand(i, t.x, t.y) * 100,
    });
  }
  // back-to-front within the tile so nearer blades overlap farther ones
  return out.sort((a, b) => a.dy - b.dy);
}

/** closed polygon with a per-corner radius: [x, y, radius][] */
function roundedPoly(ctx: CanvasRenderingContext2D, pts: [number, number, number][]): void {
  const n = pts.length;
  ctx.beginPath();
  // start halfway along the last edge so every corner gets an arcTo
  const [lx, ly] = pts[n - 1];
  const [fx, fy] = pts[0];
  ctx.moveTo((lx + fx) / 2, (ly + fy) / 2);
  for (let i = 0; i < n; i++) {
    const [x, y, r] = pts[i];
    const [nx, ny] = pts[(i + 1) % n];
    ctx.arcTo(x, y, nx, ny, r);
  }
  ctx.closePath();
}

function poly(ctx: CanvasRenderingContext2D, ...pts: number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? r : r * 0.4;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** grid point -> world units: rotate around the island centre in the ground plane, then 2:1 iso */
function project(gx: number, gy: number, gz: number, cos: number, sin: number): [number, number] {
  const dx = gx - CENTER;
  const dy = gy - CENTER;
  const u = CENTER + dx * cos - dy * sin;
  const v = CENTER + dx * sin + dy * cos;
  return [(u - v) * HW, (u + v) * HH - gz * CUBE_D];
}

/** even-odd point-in-polygon */
function inPoly(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
