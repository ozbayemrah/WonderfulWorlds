// One shared wind field, so grass, plants, leaves and the wind sound all move
// with the same gusts. Positions are world units, `now` is performance.now().

/** overall gust strength, slowly breathing between ~0.1 and 1 */
export function gust(now: number): number {
  return 0.55 + 0.45 * Math.sin(now * 0.00027) * Math.sin(now * 0.00011 + 1.3);
}

/**
 * Lean at a point: positive = blowing toward +screen-x. A wave travels across
 * the island, so you can watch gusts roll over the grass.
 */
export function wind(x: number, y: number, now: number): number {
  const wave = Math.sin(now * 0.0016 - x * 0.011 - y * 0.004);
  return 0.18 + gust(now) * (0.35 + 0.35 * wave);
}
