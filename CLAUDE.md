# CLAUDE.md

WonderfulWorlds: an interactive touch-kiosk prototype for the FH Joanneum course "CMS WS26 Project Work: Interface Design" (lecturer Karin Cepin). Group project by Emrah Özbay and Serra Sertpoyraz ("The Group Two"). The concept doc is `../TheGroupTwo_Sertpoyraz_Oezbay_CutePark.pdf` (50 MB, so extract it rather than Read it). It was called "Cute Park / Cute Village" in the doc, but **the product name is WonderfulWorlds**.

## Concept (from the PDF)
A visitor builds a cute isometric world by drag and drop, names and saves it, and gets a QR code to revisit and share it, and other visitors' worlds are listed. Brief: Action = drag/drop, touch; Response = sound, movement, animation; Atmosphere = fantastic, cute, dreamy; Style = cartoon, isometric (the moodboard is floating isometric dioramas); sound is a must, haptics optional.

## Current scope: MVP+
A 7×7 island of grass cubes with **3 height levels**, and you drag one item onto each tile top. Height is shaped with the Raise/Lower terrain tools, which sit in the same palette and use the same drag mechanic, but they *paint*: each tile the pointer passes during one drag changes by one level. Save/name/QR/gallery come next and will need a backend (no decision yet).

## Stack
Vite 6 + TypeScript, plain Canvas 2D, no framework and no game engine. Run `npm run dev`, or `npm run build` (`tsc --noEmit && vite build`). `vite.config.ts` sets `base: '/WonderfulWorlds/'`, and pushing to `main` deploys `dist/` to GitHub Pages through Actions. `?demo` in the URL fills the island at random.

## Architecture (`src/`)
- `world.ts`: grid data. Each `Tile` has `x, y, h` (logical height `MIN_LEVEL`..`MAX_LEVEL`), plus `vh`/`vel` (visual height that springs toward `h`) and a single `item`. `drawOrder` is the painter's order (x+y ascending), which stays correct with mixed heights because columns on the same diagonal never overlap. `step(tile, ±1)` changes height.
- `tools.ts`: the Raise/Lower terrain tool definitions (SVG icons, `dir`).
- **Stairs** is an item (`group: 'land'`, `procedural: true`). Its SVG is only the palette icon. `render.ts` `drawStairs()` builds 4 steps out of iso boxes (`box()` / `P()` grid-space helpers), climbing to `world.stairTarget(t)`: the higher neighbour with the smallest step up. It's re-evaluated every frame, so stairs re-aim when terrain changes. With no higher neighbour it becomes a small platform.
- **Wind + grass:** `wind.ts` holds one shared field (`gust(now)` = overall strength, `wind(x,y,now)` = local lean with a wave travelling across the island). `render.ts` `drawGrass()` draws `BLADES_PER_TILE` tapered blades per tile (layout precomputed in `makeBlades`, batched into one fill per colour). It runs in two passes, back blades before the item and front blades after it, so items stand *in* the grass. There's no grass on stairs tiles. Plants with `sway` lean with the same wind. `sound.ts` `startWind()`/`setWind()` is a soft looped-noise wind bed that follows `gust` and starts on the first pointerdown (autoplay rules).
- `ambient.ts`: drifting leaves/petals and wind streaks (`updateAir`/`drawAir`, more when it's gusty); bees (one per `flowers` tile, max 6; they leave when flowers go or at night) and lanternbugs (22, drawn with `'lighter'` compositing, night only).
- **Day/Night:** `renderer.night` eases `nightness` 0↔1. The night pass tints only drawn pixels (`source-atop`), then adds mushroom glows and lanternbugs. The sky is a CSS `body::before` layer that cross-fades via `body.night`. `?night` in the URL starts at night.
- `render.ts`: isometric projection (`TILE_W` 100 × `TILE_H` 50, `CUBE_D` 56 per level, about equal to a tile edge's projected length, so each level reads as a true 1×1×1 block. Faces carry a `PIXELS`×`PIXELS` blocky pixel texture plus a jagged pixel grass lip. Each column is clipped to a rounded silhouette (`silhouettePath`, radius `ROUND`), and the top is a rounded, gradient-shaded "cushion" (`topPath`, via the `roundedPoly` helper)), all drawn in world units under one canvas transform that fits the stage. The fit always assumes `MAX_LEVEL`, so the island never rescales while someone is building, and the geometry uses `vh` (not `h`) so height changes animate. Cube sides are drawn as per-level earth bands (`STRATA`). `pick()` hit-tests the whole column silhouette front-to-back, which makes touch forgiving. It also handles pop-in (easeOutBack), plant sway and sparkle particles.
- `items.ts`: items are inline SVG strings, **rasterized once at load** into 320px canvases. The renderer only draws bitmaps, so detailed SVGs don't cost anything per frame. To add an item, add an entry to `RAW` (`width` in world units, `anchorY` = the feet position as a fraction of the height).
- `input.ts`: Pointer Events drag and drop (palette → tile places/replaces, tile → tile moves/swaps, tile → off-island removes).
  - On touch, the aim point is lifted `TOUCH_LIFT` px above the fingertip so the finger doesn't hide the target tile.
- `greybox.ts`: **greybox is the default look** (decided 2026-12-22: the MVP gets tested with plain shapes; the art gets redone later). Cubes are flat grey blocks, and items are grey primitives with their name drawn on the tile. There is no grass, no bees/bugs/leaves and no sway. Add **`?art`** to the URL to see the original cute art, which is still all in the code (`items.ts` SVGs, `render.ts` cube/grass paths, `ambient.ts`). In greybox, `Renderer.draw` takes the `drawGreybox` path, and `body.greybox` re-skins the UI to grey in `style.css`.
- **View rotation** (greybox only): `Renderer.rotate(±1)` turns the view in 15° steps, up to ±30° (`MAX_ROT`/`ROT_STEP`), with an eased animation. It uses the ↺ ↻ buttons on the stage or the ←/→ keys.
  - `project()` rotates grid coordinates around the island centre in the ground plane, then applies the 2:1 iso projection. Every greybox drawing goes through `P()`, so it all rotates.
  - Painter's order is recomputed per angle, sorting by `(cos+sin)·x + (cos−sin)·y`. That is only valid while |angle| < 45°, which is why the limit is ±30°.
  - `pick()` tests each column's projected hexagon.
  - The art renderer (`?art`) still assumes the fixed 45° view, so the rotate buttons are hidden there.
  - `?test` exposes `window.__ww = {renderer, world}` for browser tests.
- `sound.ts`: synthesized WebAudio blips. There are no audio files yet.
- `storage.ts`: localStorage persistence of the working draft (survives reloads).
- `worlds.ts`: saved worlds.
  - `encodeWorld`/`applyWorld` pack a world into 50 chars: a format digit, then one base64url char per tile, `(h-1)*16 + itemCode`. **`ITEM_CODES` is append-only.** Reordering it changes what every old save means. The code is short enough for a URL or QR code later.
  - Gallery records `{id,name,data,thumb(JPEG dataURL ~8KB),night,created,updated}` are stored in localStorage `wonderfulworlds:gallery:v1`, capped at 60. The current id+name is stored in `wonderfulworlds:current:v1`.
  - Everything storage-related is in this file, so a server backend (cross-device, QR) only replaces these functions.
- `saves-ui.ts`: the name chip under the logo, the Save sheet (pre-filled cute name + 🎲 for another), the Worlds gallery sheet (`<dialog>`), and the toast.
  - The dirty dot compares `encodeWorld(world)` with the last saved code.
  - "New world", opening a world over unsaved changes, and delete all need two taps (kiosk-safe).
  - Opening a world plays a rise + wave pop-in animation via `vh` and `placedAt`.
  - Names are user input and are always set via `textContent`.
  - `?demo` never attaches to a saved world.

Input details:
- **Palette drag vs. scroll:** a mouse press drags straight away. A touch waits for intent: moving *along* the palette scrolls it (native, via `touch-action: pan-x`/`pan-y`), while moving *across* it, or holding for `HOLD_MS`, picks the item up. The axis is read from the palette's computed `flex-direction`, so it also works in the landscape column layout.

## Responsive / phones
- `#app` grid columns use `minmax(0, …)`. Without that, the palette's content width stretches the layout instead of scrolling. The palette centres via auto margins on its first/last child, because `justify-content:center` clips overflowing content.
- `touch-action` is set per area: body `pan-x pan-y` (no zoom), `#stage` `none`, palette `pan-x` (or `pan-y` in landscape).
- At ≤640px the header and palette go compact, at ≤400px the header buttons are icon-only, and in landscape with height ≤520px the palette becomes a right-hand column. Safe-area insets via `viewport-fit=cover`.
