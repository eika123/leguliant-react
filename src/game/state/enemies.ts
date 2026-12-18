import { getRandomInt, interpolateBetween } from "../math";
import {
  FIGURE_HITBOX_RATIOS,
  getFigureHitboxes,
  type ArrowHitEvent,
  type FigureHitboxRatios,
  type FigureHitboxes,
  type HitZone,
} from "./combat-simulation";

export type EnemyType =
  | "orc-grunt"
  | "orc-berserker"
  | "cave-troll"
  | "moss-troll"
  | "forest-spider"
  | "venom-spider";

export type EnemyState = "running" | "attacking" | "dead";

export interface EnemyDefinition {
  type: EnemyType;
  label: string;
  widthPx: number;
  heightPx: number;
  groundOverlapPx: number;
  maxHp: number;
  moveSpeedPxPerSec: number;
  stopDistancePx: number;
  runCycleSpeed: number;
  hitboxRatios: FigureHitboxRatios;
}

export interface Enemy {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  walkPhase: number;
  state: EnemyState;
}

const SPIDER_HITBOX_RATIOS: FigureHitboxRatios = {
  headWidth: 0.28,
  headHeight: 0.34,
  headCenterBiasX: 0.32,
  headTopOffset: 0.38,
  bodyWidth: 0.56,
  bodyCenterBiasX: 0.58,
};

export const ENEMY_DEFINITIONS: Record<EnemyType, EnemyDefinition> = {
  "orc-grunt": {
    type: "orc-grunt",
    label: "Orc Grunt",
    widthPx: 90,
    heightPx: 112,
    groundOverlapPx: 8,
    maxHp: 100,
    moveSpeedPxPerSec: 65,
    stopDistancePx: 54,
    runCycleSpeed: 1.8,
    hitboxRatios: FIGURE_HITBOX_RATIOS,
  },
  "orc-berserker": {
    type: "orc-berserker",
    label: "Orc Berserker",
    widthPx: 92,
    heightPx: 115,
    groundOverlapPx: 8,
    maxHp: 120,
    moveSpeedPxPerSec: 85,
    stopDistancePx: 54,
    runCycleSpeed: 2.2,
    hitboxRatios: FIGURE_HITBOX_RATIOS,
  },
  "cave-troll": {
    type: "cave-troll",
    label: "Cave Troll",
    widthPx: 128,
    heightPx: 160,
    groundOverlapPx: 10,
    maxHp: 220,
    moveSpeedPxPerSec: 40,
    stopDistancePx: 66,
    runCycleSpeed: 1.2,
    hitboxRatios: FIGURE_HITBOX_RATIOS,
  },
  "moss-troll": {
    type: "moss-troll",
    label: "Moss Troll",
    widthPx: 128,
    heightPx: 160,
    groundOverlapPx: 10,
    maxHp: 240,
    moveSpeedPxPerSec: 36,
    stopDistancePx: 66,
    runCycleSpeed: 1.1,
    hitboxRatios: FIGURE_HITBOX_RATIOS,
  },
  "forest-spider": {
    type: "forest-spider",
    label: "Forest Spider",
    widthPx: 96,
    heightPx: 72,
    groundOverlapPx: 6,
    maxHp: 60,
    moveSpeedPxPerSec: 95,
    stopDistancePx: 48,
    runCycleSpeed: 2.8,
    hitboxRatios: SPIDER_HITBOX_RATIOS,
  },
  "venom-spider": {
    type: "venom-spider",
    label: "Venom Spider",
    widthPx: 96,
    heightPx: 72,
    groundOverlapPx: 6,
    maxHp: 75,
    moveSpeedPxPerSec: 105,
    stopDistancePx: 48,
    runCycleSpeed: 3.0,
    hitboxRatios: SPIDER_HITBOX_RATIOS,
  },
};

export const ARROW_DAMAGE_CONFIG = {
  minBodyDamage: 15,
  maxBodyDamage: 60,
  headshotMultiplier: 2,
} as const;

export const INITIAL_SPAWN_RANGE_CONFIG = {
  minStageWidthRatio: 5 / 7,
  maxStageWidthRatio: 1,
} as const;

/** Creates a living enemy instance positioned with its feet resting on `groundY`. */
export function createEnemy(
  id: string,
  type: EnemyType,
  x: number,
  groundY: number,
): Enemy {
  const definition = ENEMY_DEFINITIONS[type];
  return {
    id,
    type,
    x,
    y: groundY - definition.heightPx + definition.groundOverlapPx,
    hp: definition.maxHp,
    maxHp: definition.maxHp,
    walkPhase: 0,
    state: "running",
  };
}

/**
 * Spawns the initial orc grunt and cave troll on the right side of the stage,
 * bounded so their sprites start visible inside `stageWidthPx`.
 */
export function createInitialEnemies(
  stageWidthPx: number,
  groundY: number,
  randomIntFn: (min: number, max: number) => number = getRandomInt,
): Enemy[] {
  const initialTypes: readonly { id: string; type: EnemyType }[] = [
    { id: "initial-orc-grunt", type: "orc-grunt" },
    { id: "initial-troll", type: "cave-troll" },
  ];

  return initialTypes.map(({ id, type }) => {
    const definition = ENEMY_DEFINITIONS[type];
    const maxSpawnX = Math.max(
      0,
      stageWidthPx * INITIAL_SPAWN_RANGE_CONFIG.maxStageWidthRatio -
        definition.widthPx,
    );
    const minSpawnX = Math.min(
      maxSpawnX,
      stageWidthPx * INITIAL_SPAWN_RANGE_CONFIG.minStageWidthRatio,
    );
    const spawnX = randomIntFn(Math.floor(minSpawnX), Math.floor(maxSpawnX) + 1);
    return createEnemy(id, type, spawnX, groundY);
  });
}

/** Returns the horizontal center X coordinate of an enemy sprite. */
export function getEnemyCenterX(enemy: Enemy): number {
  return enemy.x + ENEMY_DEFINITIONS[enemy.type].widthPx / 2;
}

/** Computes head and body collision rectangles using the enemy type's hitbox ratios. */
export function getEnemyHitboxes(
  enemy: Enemy,
  groundY: number,
): FigureHitboxes {
  const definition = ENEMY_DEFINITIONS[enemy.type];
  return getFigureHitboxes(
    enemy.x,
    enemy.y,
    definition.widthPx,
    definition.heightPx,
    groundY,
    definition.hitboxRatios,
  );
}

/**
 * Advances a single enemy toward `archerCenterX`, stopping at `stopDistancePx`
 * and switching to `"attacking"` without overshooting the player.
 */
export function stepEnemy(
  enemy: Enemy,
  archerCenterX: number,
  deltaTimeSec: number,
): Enemy {
  if (enemy.state === "dead") return enemy;

  const definition = ENEMY_DEFINITIONS[enemy.type];
  const enemyCenterX = getEnemyCenterX(enemy);
  const horizontalGapPx = enemyCenterX - archerCenterX;
  const distanceToStopPx = Math.abs(horizontalGapPx) - definition.stopDistancePx;

  if (distanceToStopPx <= 0) {
    return { ...enemy, state: "attacking" };
  }

  const direction = horizontalGapPx > 0 ? -1 : 1;
  const maxStepPx = definition.moveSpeedPxPerSec * deltaTimeSec;
  const stepDistancePx = Math.min(distanceToStopPx, maxStepPx);
  const hasReachedStop = stepDistancePx >= distanceToStopPx;

  return {
    ...enemy,
    x: enemy.x + direction * stepDistancePx,
    walkPhase: hasReachedStop
      ? 0
      : (enemy.walkPhase + deltaTimeSec * definition.runCycleSpeed) % 1,
    state: hasReachedStop ? "attacking" : "running",
  };
}

/** Advances all enemies toward `archerCenterX` by `deltaTimeSec`. */
export function stepEnemies(
  enemies: readonly Enemy[],
  archerCenterX: number,
  deltaTimeSec: number,
): Enemy[] {
  return enemies.map((enemy) => stepEnemy(enemy, archerCenterX, deltaTimeSec));
}

/** Calculates integer arrow damage from normalized `impactPower` and struck `hitZone`. */
export function calculateArrowDamage(
  impactPower: number,
  hitZone: HitZone,
): number {
  const baseDamage = interpolateBetween(
    ARROW_DAMAGE_CONFIG.minBodyDamage,
    ARROW_DAMAGE_CONFIG.maxBodyDamage,
    impactPower,
  );
  const zoneMultiplier =
    hitZone === "head" ? ARROW_DAMAGE_CONFIG.headshotMultiplier : 1;
  return Math.round(baseDamage * zoneMultiplier);
}

export interface AppliedArrowHit {
  targetId: string;
  damage: number;
  isCrit: boolean;
  x: number;
  y: number;
}

/**
 * Applies arrow hit events to matching living enemies, returning the surviving
 * enemy list, IDs of defeated enemies, and per-hit damage info for floating text.
 */
export function applyArrowHits(
  enemies: readonly Enemy[],
  hitEvents: readonly ArrowHitEvent[],
): {
  enemies: Enemy[];
  defeatedEnemyIds: string[];
  appliedHits: AppliedArrowHit[];
} {
  if (hitEvents.length === 0) {
    return {
      enemies: [...enemies],
      defeatedEnemyIds: [],
      appliedHits: [],
    };
  }

  const hitsByTargetId = new Map<string, ArrowHitEvent[]>();
  for (const event of hitEvents) {
    const list = hitsByTargetId.get(event.targetId) ?? [];
    list.push(event);
    hitsByTargetId.set(event.targetId, list);
  }

  const survivingEnemies: Enemy[] = [];
  const defeatedEnemyIds: string[] = [];
  const appliedHits: AppliedArrowHit[] = [];

  for (const enemy of enemies) {
    const targetHits = hitsByTargetId.get(enemy.id);
    if (!targetHits) {
      survivingEnemies.push(enemy);
      continue;
    }

    const spawnX = getEnemyCenterX(enemy);
    let totalDamage = 0;
    for (const hit of targetHits) {
      const damage = calculateArrowDamage(hit.impactPower, hit.hitZone);
      totalDamage += damage;
      appliedHits.push({
        targetId: enemy.id,
        damage,
        isCrit: hit.hitZone === "head",
        x: spawnX,
        y: enemy.y,
      });
    }

    const nextHp = Math.max(0, enemy.hp - totalDamage);
    if (nextHp <= 0) {
      defeatedEnemyIds.push(enemy.id);
    } else {
      survivingEnemies.push({ ...enemy, hp: nextHp });
    }
  }

  return { enemies: survivingEnemies, defeatedEnemyIds, appliedHits };
}
