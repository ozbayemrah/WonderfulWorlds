# WonderfulWorlds
A Interactive Kiosk Project done for Project Work: Interface Design FH Joanneum with Emrah Özbay and Serra Sertpoyraz

Visitors build their own cute isometric forest by dragging items onto a 7×7 island of grass cubes.

**Live:** https://ozbayemrah.github.io/WonderfulWorlds/ · add `?demo` to start from a pre-filled island.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173/WonderfulWorlds/
npm run build    # type-check + production build into dist/
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.

## How to use it

- Drag **Raise** or **Lower** across the island to shape hills. Every tile you pass changes by one level (3 levels).
- Drop **Stairs** next to a higher tile and they climb up to it.
- Plant flowers and bees come to visit. Press **Night** for moonlight, glowing mushrooms and lanternbugs (`?night` starts at night).
- Drag an item from the palette onto a tile. Each tile holds one item, and dropping on a full tile replaces it.
- Drag a placed item to another tile to move it. Dropping on a full tile swaps the two.
- Drag a placed item off the island to remove it.
- The island is kept in the browser (localStorage) between reloads. **Clear** empties it.
