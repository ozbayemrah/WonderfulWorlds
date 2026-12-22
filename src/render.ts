// Isometric Canvas 2D renderer.
// World units: a tile's top face is TILE_W x TILE_H (2:1 diamond), each cube
// level is CUBE_D tall. Everything is drawn in world units under one canvas
// transform, so fitting to any kiosk screen is a single scale.

import { GRID, Tile, World } from './world';
import { getItem } from './items';

export const TILE_W = 100;
export const TILE_H = 50;
export const CUBE_D = 30;
const HW = TILE_W / 2;
const HH = TILE_H / 2;
/** room above the back row for tall items */
const HEADROOM = 150;
const PAD = 24;

const POP_MS = 420;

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

const SPARKLE_COLORS = ['#ffe066', '#ff9fc4', '#9ff0c4', '#ffffff', '#c7a6ff'];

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

  constructor(
    private canvas: HTMLCanvasElement,
    private world: World,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(): void {
    const box = this.canvas.parentElement!.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(box.width * this.dpr);
    this.canvas.height = Math.round(box.height * this.dpr);
    this.canvas.style.width = `${box.width}px`;
    this.canvas.style.height = `${box.height}px`;

    const maxH = this.world.maxHeight();
    const minX = -GRID * HW;
    const maxX = GRID * HW;
    const minY = -HH - maxH * CUBE_D - HEADROOM;
    const maxY = (GRID - 1) * TILE_H + HH + 30; // + island shadow
    const sw = (box.width - PAD * 2) / (maxX - minX);
    const sh = (box.height - PAD * 2) / (maxY - minY);
    this.scale = Math.max(0.1, Math.min(sw, sh));
    this.ox = box.width / 2 - ((minX + maxX) / 2) * this.scale;
    this.oy = box.height / 2 - ((minY + maxY) / 2) * this.scale;
  }

  /** centre of a tile's top face, in world units */
  topCenter(t: Tile): { x: number; y: number } {
    return { x: (t.x - t.y) * HW, y: (t.x + t.y) * HH - t.h * CUBE_D };
  }

  /** top face centre in client (CSS px) coordinates */
  toClient(t: Tile): { x: number; y: number } {
    const c = this.topCenter(t);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + this.ox + c.x * this.scale, y: r.top + this.oy + c.y * this.scale };
  }

  /**
   * Which tile is under a client point. Tests the whole visible column
   * (top + sides), front to back, so touches are forgiving.
   */
  pick(clientX: number, clientY: number): Tile | null {
    const r = this.canvas.getBoundingClientRect();
    const px = (clientX - r.left - this.ox) / this.scale;
    const py = (clientY - r.top - this.oy) / this.scale;
    const order = this.world.drawOrder;
    for (let i = order.length - 1; i >= 0; i--) {
      const t = order[i];
      const c = this.topCenter(t);
      const dx = Math.abs(px - c.x);
      if (dx > HW) continue;
      const k = HH * (1 - dx / HW);
      if (py >= c.y - k && py <= c.y + t.h * CUBE_D + k) return t;
    }
    return null;
  }

  sparkle(t: Tile, now: number, count = 9): void {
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
        color: SPARKLE_COLORS[i % SPARKLE_COLORS.length],
        size: 3 + Math.random() * 4,
      });
    }
  }

  draw(now: number): void {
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

    for (const t of this.world.drawOrder) {
      this.drawCube(t);
      if (t === this.hover || t === this.preview?.tile) this.drawHighlight(t);
      this.drawTileItem(t, now);
    }

    this.drawSparkles(now);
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
    g.addColorStop(0, 'rgba(80, 60, 120, 0.22)');
    g.addColorStop(1, 'rgba(80, 60, 120, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCube(t: Tile): void {
    const { ctx } = this;
    const c = this.topCenter(t);
    const d = t.h * CUBE_D;
    const lip = 8;

    // left face (lit)
    ctx.fillStyle = '#c98e5b';
    poly(ctx, c.x - HW, c.y, c.x, c.y + HH, c.x, c.y + HH + d, c.x - HW, c.y + d);
    ctx.fill();
    // right face (shade)
    ctx.fillStyle = '#a8703f';
    poly(ctx, c.x, c.y + HH, c.x + HW, c.y, c.x + HW, c.y + d, c.x, c.y + HH + d);
    ctx.fill();

    // grass lip running over the top edge of both sides
    ctx.fillStyle = '#5fb84e';
    poly(ctx, c.x - HW, c.y, c.x, c.y + HH, c.x, c.y + HH + lip, c.x - HW, c.y + lip);
    ctx.fill();
    ctx.fillStyle = '#4c9e3f';
    poly(ctx, c.x, c.y + HH, c.x + HW, c.y, c.x + HW, c.y + lip, c.x, c.y + HH + lip);
    ctx.fill();

    // little drips of grass under the lip
    for (let i = 0; i < 3; i++) {
      const f = 0.15 + rand(t.x, t.y, i) * 0.7;
      const left = i % 2 === 0;
      const ex = left ? c.x - HW + f * HW : c.x + f * HW;
      const ey = left ? c.y + f * HH + lip : c.y + HH - f * HH + lip;
      ctx.fillStyle = left ? '#5fb84e' : '#4c9e3f';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 4, 3 + rand(t.y, t.x, i) * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // level seams (for stacked terrain later)
    ctx.strokeStyle = 'rgba(70, 40, 20, 0.25)';
    ctx.lineWidth = 1.5;
    for (let l = 1; l < t.h; l++) {
      const yy = l * CUBE_D;
      ctx.beginPath();
      ctx.moveTo(c.x - HW, c.y + yy);
      ctx.lineTo(c.x, c.y + HH + yy);
      ctx.lineTo(c.x + HW, c.y + yy);
      ctx.stroke();
    }

    // top face, soft checker like a mown lawn
    ctx.fillStyle = (t.x + t.y) % 2 === 0 ? '#8fd46b' : '#84cc62';
    poly(ctx, c.x, c.y - HH, c.x + HW, c.y, c.x, c.y + HH, c.x - HW, c.y);
    ctx.fill();

    // grass tufts
    ctx.strokeStyle = '#6cb851';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const u = rand(t.x, t.y, i + 10) - 0.5;
      const v = rand(t.x, t.y, i + 20) - 0.5;
      const gx = c.x + (u - v) * HW * 0.9;
      const gy = c.y + (u + v) * HH * 0.9;
      ctx.beginPath();
      ctx.moveTo(gx - 3, gy - 4);
      ctx.lineTo(gx, gy);
      ctx.lineTo(gx + 3, gy - 5);
      ctx.stroke();
    }

    // soft outline
    ctx.strokeStyle = 'rgba(60, 40, 25, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    poly(ctx, c.x, c.y - HH, c.x + HW, c.y, c.x + HW, c.y + d, c.x, c.y + HH + d, c.x - HW, c.y + d, c.x - HW, c.y);
    ctx.stroke();
  }

  private drawHighlight(t: Tile): void {
    const { ctx } = this;
    const c = this.topCenter(t);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    poly(ctx, c.x, c.y - HH, c.x + HW, c.y, c.x, c.y + HH, c.x - HW, c.y);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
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
    if (!item?.bitmap) return;
    const { ctx } = this;
    const c = this.topCenter(t);
    const w = item.width;
    const h = w * item.aspect;
    const baseY = c.y + HH * 0.15;

    // contact shadow
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = 'rgba(40, 70, 30, 0.28)';
    ctx.beginPath();
    ctx.ellipse(c.x, baseY, w * 0.36, w * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // pop-in + idle sway, both around the item's feet
    const age = now - t.placedAt;
    const pop = ghost ? 1 : age < POP_MS ? easeOutBack(Math.max(0, age / POP_MS)) : 1;
    const sway = item.sway && !ghost ? Math.sin(now / 900 + t.x * 1.7 + t.y * 2.3) * 0.03 : 0;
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
