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
  strideLengthPx: number;
  attackDamage: number;
  attackDurationSec: number;
  attackCooldownSec: number;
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
  isSwinging: boolean;
  attackElapsedSec: number;
  attackCooldownRemainingSec: number;
  hasDealtAttackDamage: boolean;
  deathElapsedSec: number;
}

export interface AppliedArrowHit {
  targetId: string;
  damage: number;
  isCrit: boolean;
  x: number;
  y: number;
}

const ENEMY_ATTACK_HIT_TRIGGER_PROGRESS = 0.45;
export const ENEMY_DEATH_DURATION_SEC = 0.65;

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
    strideLengthPx: 76,
    attackDamage: 12,
    attackDurationSec: 0.36,
    attackCooldownSec: 1.15,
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
    strideLengthPx: 78,
    attackDamage: 18,
    attackDurationSec: 0.3,
    attackCooldownSec: 0.9,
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
    strideLengthPx: 104,
    attackDamage: 24,
    attackDurationSec: 0.5,
    attackCooldownSec: 1.65,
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
    strideLengthPx: 104,
    attackDamage: 26,
    attackDurationSec: 0.52,
    attackCooldownSec: 1.75,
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
    strideLengthPx: 64,
    attackDamage: 8,
    attackDurationSec: 0.25,
    attackCooldownSec: 0.85,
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
    strideLengthPx: 64,
    attackDamage: 11,
    attackDurationSec: 0.24,
    attackCooldownSec: 0.8,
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
    isSwinging: false,
    attackElapsedSec: 0,
    attackCooldownRemainingSec: 0,
    hasDealtAttackDamage: false,
    deathElapsedSec: 0,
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
  if (enemy.state === "dead") {
    return {
      ...enemy,
      deathElapsedSec: enemy.deathElapsedSec + deltaTimeSec,
    };
  }

  const definition = ENEMY_DEFINITIONS[enemy.type];
  const enemyCenterX = getEnemyCenterX(enemy);
  const horizontalGapPx = enemyCenterX - archerCenterX;
  const distanceToStopPx = Math.abs(horizontalGapPx) - definition.stopDistancePx;
  const nextCooldownSec = Math.max(
    0,
    enemy.attackCooldownRemainingSec - deltaTimeSec,
  );

  if (distanceToStopPx <= 0) {
    if (!enemy.isSwinging && nextCooldownSec <= 0) {
      return {
        ...enemy,
        state: "attacking",
        walkPhase: 0,
        isSwinging: true,
        attackElapsedSec: 0,
        attackCooldownRemainingSec: definition.attackCooldownSec,
        hasDealtAttackDamage: false,
      };
    }

    if (enemy.isSwinging) {
      const nextElapsedSec = enemy.attackElapsedSec + deltaTimeSec;
      const isFinished = nextElapsedSec >= definition.attackDurationSec;
      return {
        ...enemy,
        state: "attacking",
        walkPhase: 0,
        isSwinging: !isFinished,
        attackElapsedSec: isFinished ? 0 : nextElapsedSec,
        attackCooldownRemainingSec: nextCooldownSec,
        hasDealtAttackDamage: isFinished ? false : enemy.hasDealtAttackDamage,
      };
    }

    return {
      ...enemy,
      state: "attacking",
      walkPhase: 0,
      attackCooldownRemainingSec: nextCooldownSec,
    };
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
      : (enemy.walkPhase + stepDistancePx / definition.strideLengthPx) % 1,
    state: hasReachedStop ? "attacking" : "running",
    isSwinging: false,
    attackElapsedSec: 0,
    attackCooldownRemainingSec: nextCooldownSec,
    hasDealtAttackDamage: false,
  };
}

/**
 * Advances all enemies toward `archerCenterX` by `deltaTimeSec` and collects
 * any melee damage dealt to the player when an enemy swing reaches its hit frame.
 */
export function stepEnemies(
  enemies: readonly Enemy[],
  archerCenterX: number,
  deltaTimeSec: number,
): { enemies: Enemy[]; playerDamage: number } {
  let playerDamage = 0;
  const nextEnemies: Enemy[] = [];
  for (const enemy of enemies) {
    const stepped = stepEnemy(enemy, archerCenterX, deltaTimeSec);
    if (stepped.state === "dead") {
      if (stepped.deathElapsedSec < ENEMY_DEATH_DURATION_SEC) {
        nextEnemies.push(stepped);
      }
      continue;
    }

    if (!stepped.isSwinging || stepped.hasDealtAttackDamage) {
      nextEnemies.push(stepped);
      continue;
    }

    const definition = ENEMY_DEFINITIONS[stepped.type];
    const hitTriggerSec =
      definition.attackDurationSec * ENEMY_ATTACK_HIT_TRIGGER_PROGRESS;
    if (stepped.attackElapsedSec >= hitTriggerSec) {
      playerDamage += definition.attackDamage;
      nextEnemies.push({ ...stepped, hasDealtAttackDamage: true });
      continue;
    }

    nextEnemies.push(stepped);
  }

  return { enemies: nextEnemies, playerDamage };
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
    if (enemy.state === "dead") {
      survivingEnemies.push(enemy);
      continue;
    }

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
      survivingEnemies.push({
        ...enemy,
        hp: 0,
        state: "dead",
        isSwinging: false,
        deathElapsedSec: 0,
      });
    } else {
      survivingEnemies.push({ ...enemy, hp: nextHp });
    }
  }

  return { enemies: survivingEnemies, defeatedEnemyIds, appliedHits };
}

/**
 * Applies flat melee blade damage to all enemies hit by a stab, returning the
 * surviving enemies, defeated IDs, and per-hit damage info for floating text.
 */
export function applyMeleeHits(
  enemies: readonly Enemy[],
  hitTargetIds: readonly string[],
  damage: number,
): {
  enemies: Enemy[];
  defeatedEnemyIds: string[];
  appliedHits: AppliedArrowHit[];
} {
  if (hitTargetIds.length === 0) {
    return {
      enemies: [...enemies],
      defeatedEnemyIds: [],
      appliedHits: [],
    };
  }

  const hitSet = new Set(hitTargetIds);
  const survivingEnemies: Enemy[] = [];
  const defeatedEnemyIds: string[] = [];
  const appliedHits: AppliedArrowHit[] = [];

  for (const enemy of enemies) {
    if (enemy.state === "dead" || !hitSet.has(enemy.id)) {
      survivingEnemies.push(enemy);
      continue;
    }

    appliedHits.push({
      targetId: enemy.id,
      damage,
      isCrit: false,
      x: getEnemyCenterX(enemy),
      y: enemy.y,
    });

    const nextHp = Math.max(0, enemy.hp - damage);
    if (nextHp <= 0) {
      defeatedEnemyIds.push(enemy.id);
      survivingEnemies.push({
        ...enemy,
        hp: 0,
        state: "dead",
        isSwinging: false,
        deathElapsedSec: 0,
      });
    } else {
      survivingEnemies.push({ ...enemy, hp: nextHp });
    }
  }

  return { enemies: survivingEnemies, defeatedEnemyIds, appliedHits };
}
