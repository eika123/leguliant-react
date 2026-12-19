import { limitToRange, type Point } from "../math";

/** Configuration defining the projective 2.5D coordinate space for the Level 1 rampart. */
export const RAMPART_PERSPECTIVE_CONFIG = {
  /** Foreground outer-right corner of the fortress wall (where the gatehouse meets the road). */
  nearOuterX: 255,
  /** Width of the foreground stone walkway deck extending left from `nearOuterX`. */
  nearWalkwayWidthPx: 145,
  /** Height of the foreground curtain wall above `groundY`. */
  nearWallHeightPx: 195,
  /** Vanishing point for the main receding curtain wall. */
  vanishingX: 520,
  vanishingY: 205,
  /** Perspective depth bounds (ratio `nearZ / farZ` sets the minimum scale at the bastion). */
  nearZ: 1.0,
  farZ: 2.65,
  /** Horizon line where the twilight sky meets the distant mountains and battlefield. */
  horizonY: 215,
  /** Endpoint where the bent rear curtain wall meets the left edge of the canvas. */
  backBendEndX: -24,
  backBendEndY: 238,
  /** Fractional inset from `outerEdgeX` into the walkway so archers stand behind the parapet. */
  walkwayArcherInsetRatio: 0.42,
  /** Height of the outer stone breastwork (parapet) above the walkway deck at foreground scale. */
  nearParapetHeightPx: 30,
  /** Height of each stone merlon above the breastwork at foreground scale. */
  nearMerlonHeightPx: 22,
  /** Normalized depth span along the outer curtain wall occupied by the wooden gate doors. */
  gateStartT: 0.06,
  gateEndT: 0.3,
} as const;

export interface RampartSlice {
  depthT: number;
  scale: number;
  outerEdgeX: number;
  innerEdgeX: number;
  baseY: number;
  deckY: number;
  wallHeightPx: number;
}

export interface RampartArcherPlacement {
  x: number;
  y: number;
  floorY: number;
  scale: number;
}

/**
 * Projects a normalized wall distance `depthT ∈ [0, 1]` (`0` = foreground gatehouse,
 * `1` = distant bastion tower) into screen space using projective foreshortening.
 */
export function projectRampartDepth(
  depthT: number,
  groundY: number,
): RampartSlice {
  const clampedDepth = limitToRange(depthT, 0, 1);
  const {
    nearOuterX,
    nearWalkwayWidthPx,
    nearWallHeightPx,
    vanishingX,
    vanishingY,
    nearZ,
    farZ,
  } = RAMPART_PERSPECTIVE_CONFIG;

  const z = nearZ + clampedDepth * (farZ - nearZ);
  const scale = nearZ / z;
  const minScale = nearZ / farZ;
  const screenProgress = (1 - scale) / (1 - minScale);

  // Pull the far bastion slightly short of the mathematical vanishing point so it remains substantial.
  const farBlend = 0.62 * screenProgress;
  const outerEdgeX = nearOuterX + (vanishingX - nearOuterX) * farBlend;
  const baseY = groundY + (vanishingY - groundY) * farBlend;
  const wallHeightPx = nearWallHeightPx * scale;
  const deckY = baseY - wallHeightPx;
  const walkwayWidthPx = nearWalkwayWidthPx * scale;
  const innerEdgeX = outerEdgeX - walkwayWidthPx;

  return {
    depthT: clampedDepth,
    scale,
    outerEdgeX,
    innerEdgeX,
    baseY,
    deckY,
    wallHeightPx,
  };
}

/**
 * Projects a point on the outer right-facing curtain wall face.
 * `heightRatio = 0` lies on the base along the siege road; `heightRatio = 1` lies on the walkway deck.
 */
export function projectGateFacePoint(
  depthT: number,
  heightRatio: number,
  groundY: number,
): Point {
  const slice = projectRampartDepth(depthT, groundY);
  const clampedHeight = limitToRange(heightRatio, 0, 1);
  return {
    x: slice.outerEdgeX,
    y: slice.baseY - clampedHeight * slice.wallHeightPx,
  };
}

/** Returns the horizontal X coordinate of the front-facing wooden gate's center. */
export function getRampartGateTargetX(groundY: number): number {
  return getRampartGateTarget(groundY).x;
}

/** Returns the exact `{ x, y }` screen coordinates at the base center of the wooden gate doors. */
export function getRampartGateTarget(groundY: number): Point {
  const gateMidT =
    (RAMPART_PERSPECTIVE_CONFIG.gateStartT +
      RAMPART_PERSPECTIVE_CONFIG.gateEndT) /
    2;
  const slice = projectRampartDepth(gateMidT, groundY);
  return { x: slice.outerEdgeX, y: slice.baseY };
}

/**
 * Returns the vertical center Y of the cobblestone siege road at horizontal coordinate `x`,
 * keeping marching monsters and battering rams walking directly on the road into the gate.
 */
export function getSiegeRoadCenterY(
  x: number,
  canvasWidthPx: number,
  groundY: number,
): number {
  const gateTarget = getRampartGateTarget(groundY);
  const roadEndCenterY = groundY - 17;
  const spanX = Math.max(1, canvasWidthPx - gateTarget.x);
  const t = limitToRange((x - gateTarget.x) / spanX, 0, 1);
  return gateTarget.y + (roadEndCenterY - gateTarget.y) * t;
}

/**
 * Computes a deterministic vertical dispersion offset (in pixels) from an enemy's ID
 * so mobs fan out naturally around the center of the gate without frame-to-frame jitter.
 */
export function getEnemyRoadOffsetPx(
  enemyId: string,
  maxSpreadPx = 22,
): number {
  let hash = 0;
  for (let i = 0; i < enemyId.length; i++) {
    hash = (hash * 31 + enemyId.charCodeAt(i)) | 0;
  }
  const normalized = (Math.abs(hash) % 1000) / 999;
  return (normalized * 2 - 1) * maxSpreadPx;
}

/**
 * Computes grounded screen placement `{ x, y, floorY, scale }` for an archer standing
 * along the receding rampart walkway at `depthT`.
 */
export function getRampartArcherPlacement(
  depthT: number,
  groundY: number,
  rigWidthPx: number,
  rigGroundOffsetY: number,
): RampartArcherPlacement {
  const slice = projectRampartDepth(depthT, groundY);
  const walkwayWidthPx = slice.outerEdgeX - slice.innerEdgeX;
  const footCenterX =
    slice.outerEdgeX -
    walkwayWidthPx * RAMPART_PERSPECTIVE_CONFIG.walkwayArcherInsetRatio;
  const floorY = slice.deckY;

  return {
    x: footCenterX - rigWidthPx / 2,
    y: floorY - rigGroundOffsetY,
    floorY,
    scale: slice.scale,
  };
}
