# CLAUDE.md

WonderfulWorlds: an interactive touch-kiosk prototype for the FH Joanneum course "CMS WS26 Project Work: Interface Design" (lecturer Karin Cepin). Group project by Emrah Özbay and Serra Sertpoyraz ("The Group Two"). The concept doc is `../TheGroupTwo_Sertpoyraz_Oezbay_CutePark.pdf` (50 MB, so extract it rather than Read it). It was called "Cute Park / Cute Village" in the doc, but **the product name is WonderfulWorlds**.

## Concept (from the PDF)
A visitor builds a cute isometric world by drag and drop, names and saves it, and gets a QR code to revisit and share it, and other visitors' worlds are listed. Brief: Action = drag/drop, touch; Response = sound, movement, animation; Atmosphere = fantastic, cute, dreamy; Style = cartoon, isometric (the moodboard is floating isometric dioramas); sound is a must, haptics optional.

## Current scope: MVP
A 7×7 island of grass cubes, and you drag one item onto each tile top. The planned next step is **3 height levels** of cubes. Save/name/QR/gallery come after that and will need a backend (no decision yet).

## Stack
Vite 6 + TypeScript, plain Canvas 2D, no framework and no game engine. Run `npm run dev`, or `npm run build` (`tsc --noEmit && vite build`). `vite.config.ts` sets `base: '/WonderfulWorlds/'`, and pushing to `main` deploys `dist/` to GitHub Pages through Actions. `?demo` in the URL fills the island at random.

## Architecture (`src/`)
- `world.ts`: grid data. Each `Tile` has `x, y, h` (height 1..`MAX_LEVEL`) plus a single `item`. `drawOrder` is the painter's order (x+y ascending).
- `render.ts`: isometric projection (`TILE_W` 100 × `TILE_H` 50, `CUBE_D` 30 per level), all drawn in world units under one canvas transform that fits the stage. `pick()` hit-tests the whole column silhouette front-to-back, which makes touch forgiving. It also handles pop-in (easeOutBack), plant sway and sparkle particles.
- `items.ts`: items are inline SVG strings, **rasterized once at load** into 320px canvases. The renderer only draws bitmaps, so detailed SVGs don't cost anything per frame. To add an item, add an entry to `RAW` (`width` in world units, `anchorY` = the feet position as a fraction of the height).
- `input.ts`: Pointer Events drag and drop (palette → tile places/replaces, tile → tile moves/swaps, tile → off-island removes).
- `sound.ts`: synthesized WebAudio blips. There are no audio files yet.
- `storage.ts`: localStorage persistence (convenience only).
