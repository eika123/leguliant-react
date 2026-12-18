import {
  ELF_ARCHER_RIG,
  STANDARD_ARROW_CONFIG,
  getArrowSpawnPoint,
  type BowConfig,
} from "../canvas/archer-renderer";
import { STRIDE_LENGTH_PX } from "../canvas/run-cycle";
import { limitToRange, type Point } from "../math";

export type HitZone = "head" | "body";

export interface Hitbox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FigureHitboxes {
  head: Hitbox;
  body: Hitbox;
}

export interface Arrow {
  id: number;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  angleRad: number;
  /** Charge power (0..1) captured when fired, delivered when hitting a target. */
  impactPower: number;
  isStuck: boolean;
  stuckElapsedSec: number;
  hitZone: HitZone | null;
}

export interface ArrowHitEvent {
  arrowId: number;
  targetId: string;
  hitZone: HitZone;
  impactPower: number;
}

export interface CanvasMetrics {
  rectLeft: number;
  rectTop: number;
  rectWidth: number;
  rectHeight: number;
  offsetWidth: number;
  offsetHeight: number;
  clientLeft: number;
  clientTop: number;
  clientWidth: number;
  clientHeight: number;
}

export const DEFAULT_CANVAS_WIDTH_PX = 640;
export const DEFAULT_CANVAS_HEIGHT_PX = 480;
export const GROUND_HEIGHT_PX = 64;
export const SPRITE_GROUND_OVERLAP_PX = 10;

export const ORC_TARGET_ID = "orc-grunt";

export const ORC_CONFIG = {
  width: 90,
  height: 140,
  rightMarginPx: 24,
  groundOverlapPx: 10,
} as const;

export const FIGURE_HITBOX_RATIOS = {
  headWidth: 0.2,
  headHeight: 0.14,
  headCenterBiasX: 0.45,
  headTopOffset: 0.13,
  bodyWidth: 0.35,
  bodyCenterBiasX: 0.52,
} as const;

export const ARROW_PHYSICS_CONFIG = {
  gravityPxPerSec2: 520,
  stuckLifetimeSec: 2.5,
  minChargePower: 0.05,
  minSpeedPxPerSec: 500,
  speedPowerRangePxPerSec: 1640,
} as const;

export const WALK_PHASE_CONFIG = {
  minMovementThresholdPx: 0.01,
  fallbackCyclesPerSec: 2.3,
} as const;

/** Returns the vertical Y coordinate of the ground line for a canvas height in pixels. */
export function getGroundY(canvasHeightPx: number): number {
  return canvasHeightPx - GROUND_HEIGHT_PX;
}

/** Returns the archer sprite's top-left Y coordinate so its feet rest slightly into the ground. */
export function getArcherPositionY(
  groundY: number,
  rigHeightPx: number,
): number {
  return groundY - rigHeightPx + SPRITE_GROUND_OVERLAP_PX;
}

/** Returns the orc target's top-left position anchored near the right edge of the stage. */
export function getOrcPosition(canvasWidthPx: number, groundY: number): Point {
  return {
    x: canvasWidthPx - ORC_CONFIG.width - ORC_CONFIG.rightMarginPx,
    y: groundY - ORC_CONFIG.height + ORC_CONFIG.groundOverlapPx,
  };
}

/** Computes head and body collision rectangles for a standing character sprite. */
export function getFigureHitboxes(
  x: number,
  y: number,
  width: number,
  height: number,
  groundY: number,
): FigureHitboxes {
  const headWidth = width * FIGURE_HITBOX_RATIOS.headWidth;
  const headHeight = height * FIGURE_HITBOX_RATIOS.headHeight;
  const headX = x + (width - headWidth) * FIGURE_HITBOX_RATIOS.headCenterBiasX;
  const headY = y + height * FIGURE_HITBOX_RATIOS.headTopOffset;

  const bodyWidth = width * FIGURE_HITBOX_RATIOS.bodyWidth;
  const bodyX = x + (width - bodyWidth) * FIGURE_HITBOX_RATIOS.bodyCenterBiasX;
  const bodyY = headY + headHeight;
  const bodyHeight = Math.max(0, groundY - bodyY);

  return {
    head: { x: headX, y: headY, width: headWidth, height: headHeight },
    body: { x: bodyX, y: bodyY, width: bodyWidth, height: bodyHeight },
  };
}

/** Returns `true` when `point` lies on or inside `hitbox`. */
export function isPointInHitbox(point: Point, hitbox: Hitbox): boolean {
  return (
    point.x >= hitbox.x &&
    point.x <= hitbox.x + hitbox.width &&
    point.y >= hitbox.y &&
    point.y <= hitbox.y + hitbox.height
  );
}

/** Returns the struck hit zone (`"head"` checked before `"body"`), or `null` on a miss. */
export function detectArrowHitZone(
  arrowPoint: Point,
  hitboxes: FigureHitboxes,
): HitZone | null {
  if (isPointInHitbox(arrowPoint, hitboxes.head)) return "head";
  if (isPointInHitbox(arrowPoint, hitboxes.body)) return "body";
  return null;
}

/**
 * Computes the aim angle in radians from `origin` to `target`.
 * Clamps horizontal delta to `>= 0` so aiming behind the shoulder stays vertical instead of flipping backward.
 */
export function calculateAimAngle(origin: Point, target: Point): number {
  const dx = Math.max(0, target.x - origin.x);
  const dy = target.y - origin.y;
  return Math.atan2(dy, dx);
}

/**
 * Spawns a fired arrow at the bow's arrow tip, capturing bounded `chargePower`
 * as `impactPower` so the shot carries its draw strength into any later hit event.
 */
export function createArrow(
  id: number,
  archerX: number,
  archerY: number,
  aimAngleRad: number,
  chargePower: number,
  bow: BowConfig,
  torsoScaleX = 1,
): Arrow {
  const boundedPower = limitToRange(
    chargePower,
    ARROW_PHYSICS_CONFIG.minChargePower,
    1,
  );
  const speedPxPerSec =
    ARROW_PHYSICS_CONFIG.minSpeedPxPerSec +
    boundedPower * ARROW_PHYSICS_CONFIG.speedPowerRangePxPerSec;
  const spawnPoint = getArrowSpawnPoint(
    archerX,
    archerY,
    aimAngleRad,
    ELF_ARCHER_RIG,
    bow,
    torsoScaleX,
    boundedPower,
  );

  return {
    id,
    x: spawnPoint.x,
    y: spawnPoint.y,
    velocityX: Math.cos(aimAngleRad) * speedPxPerSec,
    velocityY: Math.sin(aimAngleRad) * speedPxPerSec,
    angleRad: aimAngleRad,
    impactPower: boundedPower,
    isStuck: false,
    stuckElapsedSec: 0,
    hitZone: null,
  };
}

/**
 * Advances a single arrow by `deltaTimeSec`: applies gravity and checks head/body/ground
 * impact when flying, or increments `stuckElapsedSec` once embedded.
 * Emits an `ArrowHitEvent` only on the frame the arrow first hits a target hitbox.
 */
export function stepArrow(
  arrow: Arrow,
  deltaTimeSec: number,
  groundY: number,
  targetId: string,
  targetHitboxes: FigureHitboxes,
): { arrow: Arrow; hitEvent: ArrowHitEvent | null } {
  if (arrow.isStuck) {
    return {
      arrow: {
        ...arrow,
        stuckElapsedSec: arrow.stuckElapsedSec + deltaTimeSec,
      },
      hitEvent: null,
    };
  }

  const nextVelocityY =
    arrow.velocityY + ARROW_PHYSICS_CONFIG.gravityPxPerSec2 * deltaTimeSec;
  const nextX = arrow.x + arrow.velocityX * deltaTimeSec;
  const nextY = arrow.y + nextVelocityY * deltaTimeSec;
  const nextAngleRad = Math.atan2(nextVelocityY, arrow.velocityX);

  const hitZone = detectArrowHitZone({ x: nextX, y: nextY }, targetHitboxes);
  const hitsGround = nextY >= groundY;

  if (!hitZone && !hitsGround) {
    return {
      arrow: {
        ...arrow,
        x: nextX,
        y: nextY,
        velocityY: nextVelocityY,
        angleRad: nextAngleRad,
      },
      hitEvent: null,
    };
  }

  const hitEvent: ArrowHitEvent | null = hitZone
    ? {
        arrowId: arrow.id,
        targetId,
        hitZone,
        impactPower: arrow.impactPower,
      }
    : null;

  return {
    arrow: {
      ...arrow,
      x: nextX,
      y: hitsGround && !hitZone ? groundY : nextY,
      velocityY: nextVelocityY,
      angleRad: nextAngleRad,
      isStuck: true,
      hitZone,
    },
    hitEvent,
  };
}

/**
 * Advances all arrows by `deltaTimeSec`, drops off-screen or expired stuck arrows,
 * and collects any `ArrowHitEvent`s produced on this step.
 */
export function stepArrows(
  arrows: readonly Arrow[],
  deltaTimeSec: number,
  stageWidthPx: number,
  groundY: number,
  targetId: string,
  targetHitboxes: FigureHitboxes,
): { arrows: Arrow[]; hitEvents: ArrowHitEvent[] } {
  const nextArrows: Arrow[] = [];
  const hitEvents: ArrowHitEvent[] = [];

  for (const currentArrow of arrows) {
    const { arrow: updatedArrow, hitEvent } = stepArrow(
      currentArrow,
      deltaTimeSec,
      groundY,
      targetId,
      targetHitboxes,
    );
    if (hitEvent) {
      hitEvents.push(hitEvent);
    }

    const isOffScreen =
      updatedArrow.x > stageWidthPx + STANDARD_ARROW_CONFIG.width ||
      updatedArrow.x < -STANDARD_ARROW_CONFIG.width;
    const isExpired =
      updatedArrow.isStuck &&
      updatedArrow.stuckElapsedSec >= ARROW_PHYSICS_CONFIG.stuckLifetimeSec;

    if (isOffScreen || isExpired) continue;
    nextArrows.push(updatedArrow);
  }

  return { arrows: nextArrows, hitEvents };
}

/**
 * Advances the normalized walk cycle phase `[0, 1)` based on horizontal distance moved.
 * Falls back to a steady time-based cadence when pressed against a stage edge, and resets to `0` when idle.
 */
export function advanceWalkPhase(
  currentPhase: number,
  movedDistancePx: number,
  moveDirection: number,
  deltaTimeSec: number,
): number {
  if (moveDirection === 0) return 0;

  // Lock stride phase to ground distance moved (fallback to steady cadence at edges)
  const phaseDelta =
    movedDistancePx > WALK_PHASE_CONFIG.minMovementThresholdPx
      ? movedDistancePx / STRIDE_LENGTH_PX
      : deltaTimeSec * WALK_PHASE_CONFIG.fallbackCyclesPerSec;
  return (currentPhase + phaseDelta) % 1;
}

/**
 * Maps browser viewport coordinates (`clientX`, `clientY`) into logical canvas pixels,
 * accounting for CSS borders and any `transform: scale(...)` applied to the canvas or its ancestors.
 */
export function mapClientPointToCanvas(
  clientX: number,
  clientY: number,
  metrics: CanvasMetrics,
  logicalWidth: number,
  logicalHeight: number,
): Point {
  // Account for any CSS transform: scale(...) applied to the canvas or an ancestor
  const cssScaleX =
    metrics.offsetWidth > 0 ? metrics.rectWidth / metrics.offsetWidth : 1;
  const cssScaleY =
    metrics.offsetHeight > 0 ? metrics.rectHeight / metrics.offsetHeight : 1;

  // getBoundingClientRect() includes the CSS border, so offset by the scaled border width
  const innerLeft = metrics.rectLeft + metrics.clientLeft * cssScaleX;
  const innerTop = metrics.rectTop + metrics.clientTop * cssScaleY;

  const innerWidth = metrics.clientWidth * cssScaleX || metrics.rectWidth;
  const innerHeight = metrics.clientHeight * cssScaleY || metrics.rectHeight;

  return {
    x: (clientX - innerLeft) * (logicalWidth / innerWidth),
    y: (clientY - innerTop) * (logicalHeight / innerHeight),
  };
}
