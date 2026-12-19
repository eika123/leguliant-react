import {
  ELF_ARCHER_RIG,
  STANDARD_ARROW_CONFIG,
  getArrowSpawnPoint,
  type BowConfig,
} from "../canvas/archer-renderer";
import { STRIDE_LENGTH_PX } from "../canvas/run-cycle";
import { limitToRange, type Point } from "../math";
import type { GroundBuff } from "./buffs";
import type { Enemy } from "./enemies";
import type { AllyArcherState } from "./levels";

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

export interface FigureHitboxRatios {
  headWidth: number;
  headHeight: number;
  headCenterBiasX: number;
  headTopOffset: number;
  bodyWidth: number;
  bodyCenterBiasX: number;
}

export interface ArrowTarget {
  id: string;
  x: number;
  y: number;
  hitboxes: FigureHitboxes;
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
  isFireArrow: boolean;
  /** Target ID and relative offset so stuck arrows ride along with moving enemies. */
  attachedTargetId: string | null;
  attachedOffsetX: number;
  attachedOffsetY: number;
}

export interface ArrowHitEvent {
  arrowId: number;
  targetId: string;
  hitZone: HitZone;
  impactPower: number;
  isFireArrow: boolean;
}

export interface DamageNumber {
  id: number;
  value: number;
  textOverride?: string;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  isCrit: boolean;
  isPlayerDamage: boolean;
  isHeal: boolean;
  isFire: boolean;
  isImmune: boolean;
  elapsedSec: number;
  lifetimeSec: number;
}

export interface MeleeAttackState {
  isActive: boolean;
  elapsedSec: number;
  durationSec: number;
  cooldownRemainingSec: number;
  bladeSide: "front" | "back";
  hasDealtDamage: boolean;
}

export interface BloodParticle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  radiusPx: number;
  color: string;
  elapsedSec: number;
  lifetimeSec: number;
  isGrounded: boolean;
}

export interface GameWorldState {
  archerX: number;
  archerY: number;
  archerScale: number;
  archerRampartDepth: number;
  moveDirection: number;
  walkPhase: number;
  aimAngleRad: number;
  groundY: number;
  enemies: Enemy[];
  allies: AllyArcherState[];
  arrows: Arrow[];
  damageNumbers: DamageNumber[];
  bloodParticles: BloodParticle[];
  meleeAttack: MeleeAttackState;
  archerDeathElapsedSec: number;
  groundBuffs: GroundBuff[];
  elapsedTimeSec: number;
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

export const FIGURE_HITBOX_RATIOS: FigureHitboxRatios = {
  headWidth: 0.2,
  headHeight: 0.14,
  headCenterBiasX: 0.45,
  headTopOffset: 0.13,
  bodyWidth: 0.35,
  bodyCenterBiasX: 0.52,
};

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

export const DAMAGE_NUMBER_CONFIG = {
  normalLifetimeSec: 0.9,
  critLifetimeSec: 1.2,
  normalRiseSpeedPxPerSec: 52,
  critRiseSpeedPxPerSec: 68,
  gravityPxPerSec2: 40,
  spawnOffsetAboveHeadPx: 18,
  horizontalSpreadSpeedPxPerSec: 22,
} as const;

export const ARCHER_DEATH_DURATION_SEC = 0.55;

export const BLOOD_SPLATTER_CONFIG = {
  particleCount: 12,
  gravityPxPerSec2: 680,
  minSpeedPxPerSec: 95,
  maxSpeedPxPerSec: 265,
  upwardBiasSpeedPxPerSec: 110,
  minRadiusPx: 2,
  maxRadiusPx: 5,
  minLifetimeSec: 0.45,
  maxLifetimeSec: 0.9,
  groundStainLifetimeSec: 1.4,
  spreadAngleRad: 0.85,
  colors: ["#991b1b", "#dc2626", "#7f1d1d", "#b91c1c"] as readonly string[],
} as const;

export const MELEE_ATTACK_CONFIG = {
  durationSec: 0.24,
  cooldownSec: 0.32,
  damage: 38,
  hitTriggerProgress: 0.35,
  reachPx: 68,
  hitboxOffsetX: -12,
  hitboxTopRatio: 0.2,
  hitboxHeightRatio: 0.65,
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

/** Computes head and body collision rectangles for a standing character sprite. */
export function getFigureHitboxes(
  x: number,
  y: number,
  width: number,
  height: number,
  groundY: number,
  ratios: FigureHitboxRatios = FIGURE_HITBOX_RATIOS,
): FigureHitboxes {
  const headWidth = width * ratios.headWidth;
  const headHeight = height * ratios.headHeight;
  const headX = x + (width - headWidth) * ratios.headCenterBiasX;
  const headY = y + height * ratios.headTopOffset;

  const bodyWidth = width * ratios.bodyWidth;
  const bodyX = x + (width - bodyWidth) * ratios.bodyCenterBiasX;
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

/** Checks `arrowPoint` against `targets` in order, returning the first target and zone hit. */
export function detectArrowHit(
  arrowPoint: Point,
  targets: readonly ArrowTarget[],
): { target: ArrowTarget; hitZone: HitZone } | null {
  for (const target of targets) {
    const hitZone = detectArrowHitZone(arrowPoint, target.hitboxes);
    if (hitZone) {
      return { target, hitZone };
    }
  }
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
  isFireArrow = false,
  archerScale = 1,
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
    archerScale,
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
    isFireArrow,
    attachedTargetId: null,
    attachedOffsetX: 0,
    attachedOffsetY: 0,
  };
}

/**
 * Advances a single arrow by `deltaTimeSec`: applies gravity and checks target/ground
 * impact when flying, or follows its attached target while embedded.
 * Returns `arrow: null` if an attached target has been defeated.
 * Emits an `ArrowHitEvent` only on the frame the arrow first hits a target hitbox.
 */
export function stepArrow(
  arrow: Arrow,
  deltaTimeSec: number,
  groundY: number,
  targets: readonly ArrowTarget[],
): { arrow: Arrow | null; hitEvent: ArrowHitEvent | null } {
  if (arrow.isStuck) {
    if (arrow.attachedTargetId !== null) {
      const target = targets.find(
        (candidate) => candidate.id === arrow.attachedTargetId,
      );
      if (!target) {
        return { arrow: null, hitEvent: null };
      }
      return {
        arrow: {
          ...arrow,
          x: target.x + arrow.attachedOffsetX,
          y: target.y + arrow.attachedOffsetY,
          stuckElapsedSec: arrow.stuckElapsedSec + deltaTimeSec,
        },
        hitEvent: null,
      };
    }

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

  const hit = detectArrowHit({ x: nextX, y: nextY }, targets);
  const hitsGround = nextY >= groundY;

  if (!hit && !hitsGround) {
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

  if (hit) {
    return {
      arrow: {
        ...arrow,
        x: nextX,
        y: nextY,
        velocityY: nextVelocityY,
        angleRad: nextAngleRad,
        isStuck: true,
        hitZone: hit.hitZone,
        attachedTargetId: hit.target.id,
        attachedOffsetX: nextX - hit.target.x,
        attachedOffsetY: nextY - hit.target.y,
      },
      hitEvent: {
        arrowId: arrow.id,
        targetId: hit.target.id,
        hitZone: hit.hitZone,
        impactPower: arrow.impactPower,
        isFireArrow: arrow.isFireArrow,
      },
    };
  }

  return {
    arrow: {
      ...arrow,
      x: nextX,
      y: groundY,
      velocityY: nextVelocityY,
      angleRad: nextAngleRad,
      isStuck: true,
      hitZone: null,
      attachedTargetId: null,
      attachedOffsetX: 0,
      attachedOffsetY: 0,
    },
    hitEvent: null,
  };
}

/**
 * Advances all arrows by `deltaTimeSec`, drops off-screen, expired, or orphaned
 * arrows, and collects any `ArrowHitEvent`s produced on this step.
 */
export function stepArrows(
  arrows: readonly Arrow[],
  deltaTimeSec: number,
  stageWidthPx: number,
  groundY: number,
  targets: readonly ArrowTarget[],
): { arrows: Arrow[]; hitEvents: ArrowHitEvent[] } {
  const nextArrows: Arrow[] = [];
  const hitEvents: ArrowHitEvent[] = [];

  for (const currentArrow of arrows) {
    const { arrow: updatedArrow, hitEvent } = stepArrow(
      currentArrow,
      deltaTimeSec,
      groundY,
      targets,
    );
    if (hitEvent) {
      hitEvents.push(hitEvent);
    }
    if (!updatedArrow) continue;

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
 * Creates a WoW-style floating combat text entry positioned above a struck enemy.
 * Accepts an optional `spreadFactor` in `[-1, 1]` for deterministic testing.
 */
export function createDamageNumber(
  id: number,
  value: number,
  x: number,
  y: number,
  isCrit: boolean,
  spreadFactor: number = Math.random() * 2 - 1,
  isPlayerDamage = false,
  isHeal = false,
  options?: { isFire?: boolean; isImmune?: boolean; textOverride?: string },
): DamageNumber {
  const lifetimeSec = isCrit
    ? DAMAGE_NUMBER_CONFIG.critLifetimeSec
    : DAMAGE_NUMBER_CONFIG.normalLifetimeSec;
  const riseSpeedPxPerSec = isCrit
    ? DAMAGE_NUMBER_CONFIG.critRiseSpeedPxPerSec
    : DAMAGE_NUMBER_CONFIG.normalRiseSpeedPxPerSec;

  return {
    id,
    value,
    textOverride: options?.textOverride,
    x,
    y: y - DAMAGE_NUMBER_CONFIG.spawnOffsetAboveHeadPx,
    velocityX:
      spreadFactor * DAMAGE_NUMBER_CONFIG.horizontalSpreadSpeedPxPerSec,
    velocityY: -riseSpeedPxPerSec,
    isCrit,
    isPlayerDamage,
    isHeal,
    isFire: options?.isFire ?? false,
    isImmune: options?.isImmune ?? false,
    elapsedSec: 0,
    lifetimeSec,
  };
}

/** Advances floating damage numbers by `deltaTimeSec` and drops any that have expired. */
export function stepDamageNumbers(
  damageNumbers: readonly DamageNumber[],
  deltaTimeSec: number,
): DamageNumber[] {
  const nextNumbers: DamageNumber[] = [];

  for (const entry of damageNumbers) {
    const nextElapsedSec = entry.elapsedSec + deltaTimeSec;
    if (nextElapsedSec >= entry.lifetimeSec) continue;

    const nextVelocityY =
      entry.velocityY + DAMAGE_NUMBER_CONFIG.gravityPxPerSec2 * deltaTimeSec;
    nextNumbers.push({
      ...entry,
      x: entry.x + entry.velocityX * deltaTimeSec,
      y: entry.y + nextVelocityY * deltaTimeSec,
      velocityY: nextVelocityY,
      elapsedSec: nextElapsedSec,
    });
  }

  return nextNumbers;
}

/** Returns `true` when two axis-aligned hitboxes overlap. */
export function doHitboxesOverlap(first: Hitbox, second: Hitbox): boolean {
  return (
    first.x <= second.x + second.width &&
    first.x + first.width >= second.x &&
    first.y <= second.y + second.height &&
    first.y + first.height >= second.y
  );
}

/** Creates the initial idle melee attack state. */
export function createInitialMeleeAttackState(): MeleeAttackState {
  return {
    isActive: false,
    elapsedSec: 0,
    durationSec: MELEE_ATTACK_CONFIG.durationSec,
    cooldownRemainingSec: 0,
    bladeSide: "front",
    hasDealtDamage: false,
  };
}

/** Starts a new twin-blade stab if idle and off cooldown, alternating the active blade. */
export function tryStartMeleeAttack(state: MeleeAttackState): MeleeAttackState {
  if (state.isActive || state.cooldownRemainingSec > 0) {
    return state;
  }

  return {
    isActive: true,
    elapsedSec: 0,
    durationSec: MELEE_ATTACK_CONFIG.durationSec,
    cooldownRemainingSec: MELEE_ATTACK_CONFIG.cooldownSec,
    bladeSide: state.bladeSide === "front" ? "back" : "front",
    hasDealtDamage: false,
  };
}

/** Advances the melee attack timer and cooldown by `deltaTimeSec`. */
export function stepMeleeAttack(
  state: MeleeAttackState,
  deltaTimeSec: number,
): MeleeAttackState {
  const nextCooldownSec = Math.max(
    0,
    state.cooldownRemainingSec - deltaTimeSec,
  );
  if (!state.isActive) {
    return { ...state, cooldownRemainingSec: nextCooldownSec };
  }

  const nextElapsedSec = state.elapsedSec + deltaTimeSec;
  if (nextElapsedSec >= state.durationSec) {
    return {
      ...state,
      isActive: false,
      elapsedSec: 0,
      cooldownRemainingSec: nextCooldownSec,
      hasDealtDamage: false,
    };
  }

  return {
    ...state,
    elapsedSec: nextElapsedSec,
    cooldownRemainingSec: nextCooldownSec,
  };
}

/** Computes the forward stab hitbox in front of the archer sprite. */
export function getMeleeHitbox(
  archerX: number,
  archerY: number,
  rigWidthPx: number,
  rigHeightPx: number,
): Hitbox {
  return {
    x: archerX + rigWidthPx * 0.5 + MELEE_ATTACK_CONFIG.hitboxOffsetX,
    y: archerY + rigHeightPx * MELEE_ATTACK_CONFIG.hitboxTopRatio,
    width: rigWidthPx * 0.5 + MELEE_ATTACK_CONFIG.reachPx,
    height: rigHeightPx * MELEE_ATTACK_CONFIG.hitboxHeightRatio,
  };
}

/** Returns IDs of all targets whose head or body hitbox overlaps the melee stab hitbox. */
export function detectMeleeHits(
  meleeHitbox: Hitbox,
  targets: readonly ArrowTarget[],
): string[] {
  const hitIds: string[] = [];
  for (const target of targets) {
    if (
      doHitboxesOverlap(meleeHitbox, target.hitboxes.head) ||
      doHitboxesOverlap(meleeHitbox, target.hitboxes.body)
    ) {
      hitIds.push(target.id);
    }
  }
  return hitIds;
}

/**
 * Creates a directional burst of blood droplets spraying away from a melee impact.
 * Accepts an optional `randomFn` for deterministic unit tests.
 */
export function createBloodSplatter(
  originX: number,
  originY: number,
  sprayDirectionX: 1 | -1,
  randomFn: () => number = Math.random,
): BloodParticle[] {
  const particles: BloodParticle[] = [];
  const colors = BLOOD_SPLATTER_CONFIG.colors;

  for (let index = 0; index < BLOOD_SPLATTER_CONFIG.particleCount; index++) {
    const speed =
      BLOOD_SPLATTER_CONFIG.minSpeedPxPerSec +
      randomFn() *
        (BLOOD_SPLATTER_CONFIG.maxSpeedPxPerSec -
          BLOOD_SPLATTER_CONFIG.minSpeedPxPerSec);
    const baseAngleRad = sprayDirectionX === 1 ? -0.35 : Math.PI + 0.35;
    const angleRad =
      baseAngleRad +
      (randomFn() * 2 - 1) * BLOOD_SPLATTER_CONFIG.spreadAngleRad;
    const radiusPx =
      BLOOD_SPLATTER_CONFIG.minRadiusPx +
      randomFn() *
        (BLOOD_SPLATTER_CONFIG.maxRadiusPx - BLOOD_SPLATTER_CONFIG.minRadiusPx);
    const lifetimeSec =
      BLOOD_SPLATTER_CONFIG.minLifetimeSec +
      randomFn() *
        (BLOOD_SPLATTER_CONFIG.maxLifetimeSec -
          BLOOD_SPLATTER_CONFIG.minLifetimeSec);
    const colorIndex = Math.min(
      colors.length - 1,
      Math.floor(randomFn() * colors.length),
    );

    particles.push({
      x: originX + (randomFn() * 2 - 1) * 6,
      y: originY + (randomFn() * 2 - 1) * 8,
      velocityX: Math.cos(angleRad) * speed,
      velocityY:
        Math.sin(angleRad) * speed -
        BLOOD_SPLATTER_CONFIG.upwardBiasSpeedPxPerSec * randomFn(),
      radiusPx,
      color: colors[colorIndex] ?? "#dc2626",
      elapsedSec: 0,
      lifetimeSec,
      isGrounded: false,
    });
  }

  return particles;
}

/**
 * Advances blood splatter particles with gravity, flattening droplets into stains
 * when they hit `groundY` and removing expired particles.
 */
export function stepBloodParticles(
  particles: readonly BloodParticle[],
  deltaTimeSec: number,
  groundY: number,
): BloodParticle[] {
  const nextParticles: BloodParticle[] = [];

  for (const particle of particles) {
    const nextElapsedSec = particle.elapsedSec + deltaTimeSec;
    if (nextElapsedSec >= particle.lifetimeSec) continue;

    if (particle.isGrounded) {
      nextParticles.push({ ...particle, elapsedSec: nextElapsedSec });
      continue;
    }

    const nextVelocityY =
      particle.velocityY +
      BLOOD_SPLATTER_CONFIG.gravityPxPerSec2 * deltaTimeSec;
    const nextX = particle.x + particle.velocityX * deltaTimeSec;
    const nextY = particle.y + nextVelocityY * deltaTimeSec;

    if (nextY >= groundY) {
      nextParticles.push({
        ...particle,
        x: nextX,
        y: groundY + 1,
        velocityX: 0,
        velocityY: 0,
        elapsedSec: nextElapsedSec,
        lifetimeSec: Math.max(
          particle.lifetimeSec,
          nextElapsedSec + BLOOD_SPLATTER_CONFIG.groundStainLifetimeSec,
        ),
        isGrounded: true,
      });
      continue;
    }

    nextParticles.push({
      ...particle,
      x: nextX,
      y: nextY,
      velocityY: nextVelocityY,
      elapsedSec: nextElapsedSec,
    });
  }

  return nextParticles;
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
