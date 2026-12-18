---
description: Code readability rules for leguliant — clear naming, no magic numbers, and simple structure.
---

# Code Readability Rules

Write code for humans first. Optimize for clarity before cleverness or brevity.

## 1. Clear, Descriptive Naming

- Use full, meaningful names for variables, parameters, and functions. Avoid cryptic abbreviations (`px`, `sy`, `u`, `k0`, `solPos`) outside trivial local geometry (`x`, `y`, `dx`, `dy`, `dt` for standard coordinates/time delta).
- Name booleans as predicates (`isRunning`, `isCharging`, `hasDischarged`, `facingLeft`).
- Include units when ambiguity is possible (`durationMs`, `speedPxPerSec`, `angleRad`, `offsetX`).

## 2. Avoid Magic Numbers

- Extract meaningful numeric literals into named constants at the top of the module or in config objects (`HEAD_SPLIT_RATIO = 56 / 200`, `STRIDE_LENGTH_PX = 95`, `GRAVITY_PX_PER_SEC2 = 520`).
- Group related geometry or sprite dimensions into typed configs (like `SoldierRigConfig`, `BowConfig`, `ArrowSpriteConfig`) rather than scattering raw coordinates across functions.
- Self-evident structural values (`0`, `1`, `2`, `Math.PI`, array index increments) do not need constants.

## 3. Keep Structure Easy to Scan

- Prefer explicit braces and early returns over multi-line ternaries or clever one-liners.
- Keep pure math and state logic separate from React hooks and Canvas rendering so functions stay short, focused, and testable.
- Keep each function focused on a single job; extract helpers as soon as a block needs a mental pause to read.
- Comment _why_ a non-obvious constraint or formula exists, not what the next line obviously does.

## 4. Keep Changes Scoped

- Follow existing patterns and naming in the touched files, and run `bun test && bun run typecheck && bun run build` to verify changes.
