---
name: add-character-layer
description: >-
  Separates or adds an animated character SVG layer (cloak, hair, quiver, armor,
  or limbs) for leguliant's soldier and archer renderers while preserving rig
  splits, spine alignment, and invariant limb kinematics.
---

# Add Character Layer

Use this workflow when extracting or adding a procedural/SVG layer on `elf-archer.svg` or another soldier rig:

## Rig Conventions

- Keep separated layer SVGs in `icons/archer/<part>.svg` using the **same `viewBox="0 0 140 200"`** as `elf-archer.svg` so resting poses align pixel-for-pixel.
- `drawSoldierBody` splits the sprite horizontally while running (`RUNNING_TORSO_SCALE_X = 0.64`):
  - Head: `0..56/200` (unscaled). Do not leave flowing hair or attachments crossing `y = 56` inside `elf-archer.svg`.
  - Upper torso + vest + belt: `56/200..115/200` (narrowed around `spineCenterRatioX = 58/140`).
  - Lower tunic skirt: `115/200..142/200` (flares and wobbles in strips synced to `walkPhase`).
- Keep physical limb lengths invariant:
  - Reuse `solveTwoBoneIK` from `src/game/canvas/run-cycle.ts` (`bendSign = -1` for forward-bending knees, `+1` for elbows).
  - For joints that attach to the torso, compute anchors via `getSoldierShoulder(...)` so they track `torsoScaleX` while running.
- Use `drawTaperedLimb`, `drawShoulderCap` (between upper arm and forearm), `drawBracer`, and `drawHand` from `src/game/canvas/soldier-renderer.ts`.

## Steps

1. Extract the layer into its own SVG matching `viewBox="0 0 140 200"` and remove it from the base body SVG.
2. Add the anchor ratio to `SoldierRigConfig` / `ELF_SOLDIER_RIG` and a `drawSoldier<Part>(...)` helper in `src/game/canvas/soldier-renderer.ts`.
3. Call it in the right back-to-front order inside `renderArcher` in `src/game/canvas/archer-renderer.ts`.
4. Preload the SVG once in `spritesRef` inside `src/game/canvas/game-canvas.tsx`.
5. Verify with `bun test && bun run typecheck && bun run build`.
