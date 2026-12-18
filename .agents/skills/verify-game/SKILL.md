---
name: verify-game
description: >-
  Verifies the leguliant game after code or SVG asset changes by running unit
  tests, TypeScript typechecking, and the production Bun build.
---

# Verify Game

Run these checks from the repository root (`/workspaces/leguliant`):

## Steps

1. Run unit tests (including run-cycle and arm IK invariants):
   `bun test`
2. Run TypeScript checking:
   `bun run typecheck`
3. Run the production bundle build to confirm all `.svg` imports and modules bundle cleanly:
   `bun run build`

## Notes

- If a change adds or renames an export or updates an `.svg` while `bun run dev` (`bun --hot`) is running, remind the user to hard-reload the browser (`Ctrl+Shift+R` / `Cmd+Shift+R`) if they hit a stale HMR module cache.
