---
name: add-bow-or-equipment
description: >-
  Adds a new interchangeable bow to leguliant, keeping its SVG asset, BowConfig
  geometry, vector draw curve, resting arrow nock alignment, and sprite preload
  in sync.
---

# Add Bow or Equipment

Follow these steps when adding a new bow (e.g., for bow upgrades or swapping):

## Steps

1. Add the standalone bow SVG icon in `icons/archer/bows/<bow-id>.svg` using `viewBox="0 0 40 150"` (scaled `0.8×` to `32×120` in canvas space), without a static bowstring `<line>`.
   - Keep the bow symmetric around the grip center (`y = 75` in SVG space → `gripY = 60.0` in canvas space) so bending stays balanced.
2. In `src/game/canvas/archer-renderer.ts`:
   - Add `"<bow-id>"` to the `BowId` union type.
   - Add a `BowConfig` constant with `id: "<bow-id>"`, `width: 32`, `height: 120`, `gripX`, `gripY`, `stringX`, `stringTopY`, `stringBottomY`, `arrowTipOffset`, and `stringColor`.
   - Keep the resting nock aligned with the string:
     `arrowTipOffset ≈ stringX + STANDARD_ARROW_CONFIG.width - STANDARD_ARROW_CONFIG.nockOffsetFromTail`.
   - Register the config in `BOW_CONFIGS`.
   - If the bow should bend crisply at any DPR without raster pixelation, add a vector drawing helper (like `drawRecurveLongbow` / `drawElvenLongbow`) and wire it into `drawVectorBow(...)`.
3. In `src/game/canvas/game-canvas.tsx`:
   - Import the new `.svg` and preload it inside `spritesRef.current.bows` in the mount `useEffect(..., [])`.
4. Verify with `bun test && bun run typecheck && bun run build`.
