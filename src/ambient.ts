// Ambient life: bees by day (only where flowers grow), lanternbugs by night.
// All procedural, drawn in world units inside the renderer's transform.

import { Tile, World } from './world';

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
