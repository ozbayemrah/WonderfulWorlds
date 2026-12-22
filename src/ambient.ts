// Ambient life: bees by day (only where flowers grow), lanternbugs by night.
// All procedural, drawn in world units inside the renderer's transform.

import { Tile, World } from './world';
import { gust } from './wind';

interface Leaf {
  x: number;
  y: number;
  vx: number;
  phase: number;
  rot: number;
  spin: number;
  color: string;
  size: number;
}

interface Streak {
  y: number;
  x0: number;
  born: number;
  life: number;
  len: number;
  amp: number;
  phase: number;
}

// world-space box the air life moves through (a bit wider than the island)
const AIR_X0 = -460;
const AIR_X1 = 460;
const AIR_Y0 = -330;
const AIR_Y1 = 300;
const LEAF_COLORS = ['#8fd46b', '#b9e57a', '#ffc2d6', '#ffe9a8', '#78bf52'];

type TopCenter = (t: Tile) => { x: number; y: number };

const INK = '#3b2a1e';
const MAX_BEES = 6;
const FLY_COUNT = 22;

interface Bee {
  x: number;
  y: number;
  vx: number;
  home: Tile | null;
  until: number;
  phase: number;
  alpha: number;
  leaving: boolean;
}

interface Bug {
  tile: Tile;
  ox: number;
  oy: number;
  phase: number;
  speed: number;
}

const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

export class Ambient {
  private bees: Bee[] = [];
  private bugs: Bug[] = [];
  private leaves: Leaf[] = [];
  private streaks: Streak[] = [];

  constructor(
    private world: World,
    private topCenter: TopCenter,
  ) {
    for (let i = 0; i < FLY_COUNT; i++) {
      this.bugs.push({
        tile: pick(world.tiles),
        ox: (Math.random() - 0.5) * 80,
        oy: (Math.random() - 0.5) * 30,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.9,
      });
    }
  }

  /** f = elapsed frames at 60 fps */
  update(now: number, f: number, night: number): void {
    const flowers = this.world.tiles.filter((t) => t.item === 'flowers');
    // bees go home at night
    const want = night > 0.5 ? 0 : Math.min(MAX_BEES, flowers.length);

    for (const b of this.bees) {
      if (b.leaving) continue;
      if (!b.home || b.home.item !== 'flowers' || now > b.until) {
        if (flowers.length) {
          b.home = pick(flowers);
          b.until = now + 3500 + Math.random() * 5000;
        } else b.leaving = true;
      }
    }

    let active = this.bees.filter((b) => !b.leaving);
    for (let i = active.length; i > want; i--) active[i - 1].leaving = true;
    for (let i = active.length; i < want; i++) {
      const home = pick(flowers);
      const c = this.topCenter(home);
      this.bees.push({
        x: c.x + (Math.random() - 0.5) * 200,
        y: c.y - 160,
        vx: 0,
        home,
        until: now + 3000 + Math.random() * 4000,
        phase: Math.random() * Math.PI * 2,
        alpha: 0,
        leaving: false,
      });
    }

    for (const b of this.bees) {
      if (b.leaving) {
        b.alpha -= 0.025 * f;
        b.y -= 1.4 * f;
        b.x += b.vx * f;
        continue;
      }
      b.alpha = Math.min(1, b.alpha + 0.04 * f);
      const c = this.topCenter(b.home!);
      const tx = c.x + Math.sin(now * 0.0021 + b.phase) * 26;
      const ty = c.y - 36 + Math.sin(now * 0.0033 + b.phase * 1.3) * 10;
      const k = 1 - Math.pow(1 - 0.035, f);
      const nx = b.x + (tx - b.x) * k;
      b.vx = (nx - b.x) / Math.max(f, 0.001);
      b.x = nx;
      b.y += (ty - b.y) * k;
    }
    this.bees = this.bees.filter((b) => b.alpha > 0);

    this.updateAir(now, f);
  }

  /** leaves/petals riding the wind, and soft streaks when a gust picks up */
  private updateAir(now: number, f: number): void {
    const g = gust(now);
    const wantLeaves = Math.round(3 + g * 6);
    if (this.leaves.length < wantLeaves && Math.random() < 0.02 * f) {
      this.leaves.push({
        x: AIR_X0,
        y: AIR_Y0 + Math.random() * (AIR_Y1 - AIR_Y0),
        vx: 0.7 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.08,
        color: pick(LEAF_COLORS),
        size: 3.5 + Math.random() * 3,
      });
    }
    for (const l of this.leaves) {
      l.x += l.vx * (0.6 + g * 1.6) * f;
      l.y += Math.sin(now * 0.002 + l.phase) * 0.45 * f + 0.05 * f;
      l.rot += l.spin * (1 + g) * f;
    }
    this.leaves = this.leaves.filter((l) => l.x < AIR_X1 && l.y < AIR_Y1 + 40);

    if (g > 0.6 && this.streaks.length < 3 && Math.random() < 0.012 * f) {
      this.streaks.push({
        y: AIR_Y0 + 40 + Math.random() * (AIR_Y1 - AIR_Y0 - 80),
        x0: AIR_X0 + Math.random() * 200,
        born: now,
        life: 1800 + Math.random() * 900,
        len: 120 + Math.random() * 90,
        amp: 5 + Math.random() * 7,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.streaks = this.streaks.filter((s) => now - s.born < s.life);
  }

  drawAir(ctx: CanvasRenderingContext2D, now: number): void {
    // streaks: a short sine-shaped stroke that travels and fades in/out
    ctx.lineCap = 'round';
    for (const s of this.streaks) {
      const k = (now - s.born) / s.life;
      const head = s.x0 + k * 520;
      const fade = Math.sin(Math.PI * k);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * fade})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const x = head - s.len + (s.len * i) / 14;
        const y = s.y + Math.sin(x * 0.03 + s.phase) * s.amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    for (const l of this.leaves) {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(now * 0.004 + l.phase))); // tumbling
      ctx.beginPath();
      ctx.ellipse(0, 0, l.size, l.size * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = l.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(59, 42, 30, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawBees(ctx: CanvasRenderingContext2D, now: number): void {
    for (const b of this.bees) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.alpha);
      ctx.translate(b.x, b.y + Math.sin(now * 0.012 + b.phase) * 1.5);
      if (b.vx < -0.02) ctx.scale(-1, 1);

      // wings
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.05 + b.phase));
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.strokeStyle = 'rgba(59,42,30,0.6)';
      ctx.lineWidth = 1.2;
      for (const [wx, rot] of [
        [-2, -0.45],
        [3, 0.35],
      ]) {
        ctx.beginPath();
        ctx.ellipse(wx, -7, 3.6, 6.5 * flap + 1, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // body + stripes
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd84d';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = INK;
      ctx.fillRect(-3.6, -7, 2.4, 14);
      ctx.fillRect(1, -7, 2.4, 14);
      ctx.restore();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // stinger + eye
      ctx.beginPath();
      ctx.moveTo(-8, -1.5);
      ctx.lineTo(-11, 0);
      ctx.lineTo(-8, 1.5);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(5, -1.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** draw with 'lighter' compositing already set by the caller */
  drawBugs(ctx: CanvasRenderingContext2D, now: number, alpha: number): void {
    for (const g of this.bugs) {
      const c = this.topCenter(g.tile);
      const x = c.x + g.ox + Math.sin(now * 0.0006 * g.speed + g.phase) * 26;
      const y = c.y - 48 + g.oy + Math.sin(now * 0.001 * g.speed + g.phase * 2) * 16;
      const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(now * 0.0028 * g.speed + g.phase), 2);
      const a = alpha * pulse;
      const grd = ctx.createRadialGradient(x, y, 0, x, y, 18);
      grd.addColorStop(0, `rgba(255, 236, 140, ${0.75 * a})`);
      grd.addColorStop(0.4, `rgba(200, 255, 140, ${0.25 * a})`);
      grd.addColorStop(1, 'rgba(200, 255, 140, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 252, 215, ${a})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
