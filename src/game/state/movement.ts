import { limitToRange } from "../math";

export type ChargePhase = "idle" | "charging" | "released";

export const DEFAULT_CHARGE_DURATION_MS = 1200;
export const CHARGE_TICK_INTERVAL_MS = 25;

export const MOVE_SPEED_PX_PER_SEC = 220;
export const INITIAL_ARCHER_X_PX = 24;
export const INITIAL_ENEMY_X_OFFSET = 24;
export const DEFAULT_STAGE_WIDTH_PX = 640;
export const ARCHER_RIGHT_MARGIN_PX = 140;

export const MAX_FRAME_DELTA_SEC = 0.05;
export const MS_PER_SECOND = 1000;

export const GAME_CONTROLS = {
  chargeKey: "Space",
  meleeKey: "KeyF",
  moveLeftKey: "KeyJ",
  moveRightKey: "KeyK",
  restartKey: "KeyR",
} as const;

export const PLAYER_HEALTH_CONFIG = {
  maxHp: 100,
  vitalityBuffHealAmount: 35,
} as const;

/** Converts left/right hold states into `-1` (left), `1` (right), or `0` (idle/cancelled). */
export function getMoveDirection(
  isMovingLeft: boolean,
  isMovingRight: boolean,
): -1 | 0 | 1 {
  if (isMovingLeft === isMovingRight) return 0;
  return isMovingRight ? 1 : -1;
}

/** Converts elapsed frame time in milliseconds to seconds, capped at `MAX_FRAME_DELTA_SEC`. */
export function limitFrameDeltaSec(elapsedMs: number): number {
  return limitToRange(elapsedMs / MS_PER_SECOND, 0, MAX_FRAME_DELTA_SEC);
}

/** Advances `currentX` by movement speed and time delta while keeping the archer inside stage bounds. */
export function stepArcherX(
  currentX: number,
  moveDirection: number,
  deltaTimeSec: number,
  stageWidthPx: number,
): number {
  if (moveDirection === 0) return currentX;
  const maxArcherX = Math.max(0, stageWidthPx - ARCHER_RIGHT_MARGIN_PX);
  const nextX = currentX + moveDirection * MOVE_SPEED_PX_PER_SEC * deltaTimeSec;
  return limitToRange(nextX, 0, maxArcherX);
}

/** Subtracts non-negative `elapsedMs` from `remainingMs`, flooring the result at `0`. */
export function stepRemainingTimeMs(
  remainingMs: number,
  elapsedMs: number,
): number {
  return Math.max(0, remainingMs - Math.max(0, elapsedMs));
}

/**
 * Converts remaining countdown time into normalized draw power in `[0, 1]`.
 * A `totalDurationMs <= 0` resolves immediately to full power (`1`).
 */
export function computeChargePower(
  remainingMs: number,
  totalDurationMs: number,
): number {
  if (totalDurationMs <= 0) return 1;
  return limitToRange(1 - remainingMs / totalDurationMs, 0, 1);
}
